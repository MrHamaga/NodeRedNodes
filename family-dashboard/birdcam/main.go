// The dashboard starts a single HLS muxer on demand. No LAN listener.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/bluenviron/gohlslib/v2"
	"github.com/bluenviron/gohlslib/v2/pkg/codecs"
	"github.com/bluenviron/gortsplib/v5"
	"github.com/bluenviron/gortsplib/v5/pkg/base"
	"github.com/bluenviron/gortsplib/v5/pkg/format"
	"github.com/bluenviron/mediacommon/v2/pkg/codecs/h264"
	"github.com/pion/rtp"
)

type camera struct {
	IP, MAC      string
	RTSPPort     int    `json:"rtspPort"`
	RTSPPath     string `json:"rtspPath"`
	AudioEnabled bool   `json:"audioEnabled"`
}

func (cam camera) address() string {
	return net.JoinHostPort(cam.IP, strconv.Itoa(cam.RTSPPort))
}

func parseCamera(data []byte) (camera, *base.URL, error) {
	cam := camera{RTSPPort: 554, RTSPPath: "/stream1", AudioEnabled: true}
	if err := json.Unmarshal(data, &cam); err != nil {
		return cam, nil, err
	}
	ip := net.ParseIP(cam.IP)
	mac, err := net.ParseMAC(cam.MAC)
	if ip.To4() == nil || ip.String() != cam.IP || err != nil || len(mac) != 6 || !strings.EqualFold(mac.String(), cam.MAC) {
		return cam, nil, errors.New("invalid camera address")
	}
	if cam.RTSPPort < 1 || cam.RTSPPort > 65535 {
		return cam, nil, errors.New("invalid RTSP port")
	}
	// Only the path and query may vary. The dial guard uses the same host and port.
	u, err := url.ParseRequestURI(cam.RTSPPath)
	if err != nil || !strings.HasPrefix(cam.RTSPPath, "/") || strings.HasPrefix(u.Path, "//") || strings.ContainsAny(cam.RTSPPath, " #\\") {
		return cam, nil, errors.New("invalid RTSP path")
	}
	u.Scheme, u.Host = "rtsp", cam.address()
	return cam, (*base.URL)(u), nil
}

// Check the expected LAN neighbor before the RTSP client sends credentials.
// Never follow a camera redirect to another host.
func (cam camera) dial(ctx context.Context, network, addr string) (net.Conn, error) {
	if addr != cam.address() {
		return nil, errors.New("unexpected address")
	}
	conn, err := (&net.Dialer{}).DialContext(ctx, "tcp", addr)
	if err != nil {
		return nil, err
	}
	arp, _ := os.ReadFile("/proc/net/arp")
	for _, row := range strings.Split(string(arp), "\n") {
		f := strings.Fields(row)
		if len(f) == 6 && f[0] == cam.IP && strings.EqualFold(f[3], cam.MAC) {
			return conn, nil
		}
	}
	conn.Close()
	return nil, errors.New("camera changed")
}

func main() {
	// Only fixed status codes go to stdout. Never log library errors or URLs.
	log.SetOutput(io.Discard)
	go func() { io.Copy(io.Discard, os.Stdin); os.Exit(0) }()
	if status := run(); status != "" {
		fmt.Println(status)
		os.Exit(1)
	}
}

func run() string {
	var account struct{ Username, Password string }
	b, err := os.ReadFile("camera.json")
	if err != nil {
		return "config"
	}
	cam, u, err := parseCamera(b)
	if err != nil {
		return "config"
	}
	b, err = os.ReadFile(os.Getenv("HOME") + "/.config/familie-birdcam/account.json")
	if err != nil || json.Unmarshal(b, &account) != nil || account.Username == "" || account.Password == "" {
		return "account"
	}
	u.User = url.UserPassword(account.Username, account.Password)
	tcp := gortsplib.ProtocolTCP
	c := &gortsplib.Client{Scheme: u.Scheme, Host: u.Host, Protocol: &tcp, DialContext: cam.dial, ReadTimeout: 8 * time.Second, WriteTimeout: 5 * time.Second}
	if c.Start() != nil {
		return "connect"
	}
	var audio *audioEncoder
	var activeMux *gohlslib.Muxer
	defer func() {
		c.Close()
		if audio != nil {
			audio.close()
		}
		if activeMux != nil {
			activeMux.Close()
		}
	}()
	desc, res, err := c.Describe(u)
	if err != nil {
		if res != nil && res.StatusCode == 401 {
			return "authentication"
		}
		return "describe"
	}
	var video *format.H264
	media := desc.FindFormat(&video)
	if media == nil {
		return "codec"
	}
	dec, err := video.CreateDecoder()
	if err != nil {
		return "decoder"
	}
	if _, err = c.Setup(desc.BaseURL, media, 0, 0); err != nil {
		return "setup"
	}
	track := &gohlslib.Track{Codec: &codecs.H264{SPS: video.SPS, PPS: video.PPS}, ClockRate: video.ClockRate()}
	mux := &gohlslib.Muxer{Tracks: []*gohlslib.Track{track}, Variant: gohlslib.MuxerVariantFMP4, SegmentCount: 6, SegmentMinDuration: 700 * time.Millisecond, SegmentMaxSize: 6 << 20}
	var writes sync.Mutex
	if cam.AudioEnabled {
		audio = prepareAudio(c, desc, mux)
	}
	if mux.Start() != nil {
		return "mux"
	}
	activeMux = mux
	if audio != nil {
		audio.start(mux, &writes)
	}
	var lastFrame, lastRequest atomic.Int64
	now := func() int64 { return time.Now().Unix() }
	lastRequest.Store(now())
	lastFrame.Store(now())
	started := false
	c.OnPacketRTP(media, video, func(pkt *rtp.Packet) {
		pts, ok := c.PacketPTS(media, pkt)
		if !ok {
			return
		}
		au, ts, err := dec.Decode2(pkt)
		if err != nil {
			return
		}
		if !started && !h264.IsRandomAccess(au) {
			return
		}
		started = true
		writes.Lock()
		defer writes.Unlock()
		if mux.WriteH264(track, time.Now(), pts+int64(int32(ts-pkt.Timestamp)), au) == nil {
			lastFrame.Store(now())
		}
	})
	if _, err = c.Play(nil); err != nil {
		return "play"
	}
	sock, err := net.Listen("unix", "relay.sock")
	if err != nil {
		return "socket"
	}
	defer sock.Close()
	srv := &http.Server{ReadHeaderTimeout: 4 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		lastRequest.Store(now())
		mux.Handle(w, r)
	})}
	defer srv.Close()
	done := make(chan struct{}, 2)
	go func() { srv.Serve(sock); done <- struct{}{} }()
	go func() { c.Wait(); done <- struct{}{} }()
	fmt.Println("ready")
	tick := time.NewTicker(time.Second)
	defer tick.Stop()
	for {
		select {
		case <-done:
			return "offline"
		case <-tick.C:
			if now()-lastRequest.Load() >= 18 {
				return ""
			}
			if now()-lastFrame.Load() >= 10 {
				return "stalled"
			}
		}
	}
}
