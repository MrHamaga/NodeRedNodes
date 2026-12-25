package main

import (
	"bufio"
	"io"
	"os/exec"
	"sync"
	"time"

	"github.com/bluenviron/gohlslib/v2"
	"github.com/bluenviron/gohlslib/v2/pkg/codecs"
	"github.com/bluenviron/gortsplib/v5"
	"github.com/bluenviron/gortsplib/v5/pkg/description"
	"github.com/bluenviron/gortsplib/v5/pkg/format"
	"github.com/bluenviron/mediacommon/v2/pkg/codecs/mpeg4audio"
	"github.com/pion/rtp"
)

type stamp struct {
	pts int64
	at  time.Time
}
type audioEncoder struct {
	cmd    *exec.Cmd
	input  io.WriteCloser
	output io.ReadCloser
	track  *gohlslib.Track
	stamps chan stamp
	reader sync.WaitGroup
}

func prepareAudio(c *gortsplib.Client, desc *description.Session, mux *gohlslib.Muxer) *audioEncoder {
	var sound *format.G711
	media := desc.FindFormat(&sound)
	if media == nil || sound.SampleRate != 8000 || sound.ChannelCount != 1 {
		return nil
	}
	encoding := "pcma"
	if sound.MULaw {
		encoding = "pcmu"
	}
	a := &audioEncoder{
		cmd:    exec.Command("/usr/bin/python3", "-B", "audio.py", encoding),
		stamps: make(chan stamp, 64),
		track: &gohlslib.Track{Name: "Birdcam", IsDefault: true, ClockRate: 16000,
			Codec: &codecs.MPEG4Audio{Config: mpeg4audio.AudioSpecificConfig{Type: mpeg4audio.ObjectTypeAACLC, SampleRate: 16000, ChannelConfig: 1, ChannelCount: 1}}},
	}
	var err error
	if a.input, err = a.cmd.StdinPipe(); err != nil {
		return nil
	}
	if a.output, err = a.cmd.StdoutPipe(); err != nil {
		a.input.Close()
		return nil
	}
	if err = a.cmd.Start(); err != nil {
		return nil
	}
	if _, err = c.Setup(desc.BaseURL, media, 0, 0); err != nil {
		a.close()
		return nil
	}
	mux.Tracks = append(mux.Tracks, a.track)
	// 512 G.711 samples at 8 kHz become one 1024-sample AAC frame at 16 kHz.
	// Preserve RTP time across packet boundaries and encoder buffering.
	var block [512]byte
	used := 0
	var first stamp
	c.OnPacketRTP(media, sound, func(pkt *rtp.Packet) {
		pts, ok := c.PacketPTS(media, pkt)
		if !ok {
			return
		}
		payload := pkt.Payload
		for len(payload) > 0 {
			if used == 0 {
				first = stamp{2 * pts, time.Now()}
			}
			n := copy(block[used:], payload)
			used += n
			pts += int64(n)
			payload = payload[n:]
			if used == len(block) {
				used = 0
				select {
				case a.stamps <- first:
					if _, err := a.input.Write(block[:]); err != nil {
						return
					}
				default:
					return
				}
			}
		}
	})
	return a
}

func (a *audioEncoder) start(mux *gohlslib.Muxer, writes *sync.Mutex) {
	a.reader.Add(1)
	go func() {
		defer a.reader.Done()
		defer a.output.Close()
		r := bufio.NewReader(a.output)
		for {
			frame, ok := readAAC(r)
			if !ok {
				return
			}
			select {
			case t := <-a.stamps:
				writes.Lock()
				err := mux.WriteMPEG4Audio(a.track, t.at, t.pts, [][]byte{frame})
				writes.Unlock()
				if err != nil {
					return
				}
			default:
				return
			}
		}
	}()
}

// Accept only CRC-free AAC-LC ADTS, mono, 16 kHz, one access unit.
func readAAC(r io.Reader) ([]byte, bool) {
	var h [7]byte
	if _, err := io.ReadFull(r, h[:]); err != nil || h[0] != 255 || h[1]&0xf7 != 0xf1 ||
		h[2]>>2 != 0x18 || h[2]&1 != 0 || h[3]>>6 != 1 || h[6]&3 != 0 {
		return nil, false
	}
	size := int(h[3]&3)<<11 | int(h[4])<<3 | int(h[5]>>5)
	if size <= len(h) {
		return nil, false
	}
	frame := make([]byte, size-len(h))
	_, err := io.ReadFull(r, frame)
	return frame, err == nil
}

func (a *audioEncoder) close() {
	a.input.Close()
	a.cmd.Process.Kill()
	a.reader.Wait()
	a.cmd.Wait()
}
