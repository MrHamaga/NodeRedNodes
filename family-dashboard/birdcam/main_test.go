package main

import (
	"context"
	"os"
	"testing"
)

const addressFields = `"IP":"192.0.2.10","MAC":"02:00:00:00:00:01"`

func TestCameraDefaults(t *testing.T) {
	example, err := os.ReadFile("camera.example.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, data := range [][]byte{example, []byte("{" + addressFields + "}")} {
		cam, u, err := parseCamera(data)
		if err != nil || !cam.AudioEnabled || u.String() != "rtsp://192.0.2.10:554/stream1" {
			t.Fatal("unexpected default camera settings")
		}
	}
}

func TestCameraOverrides(t *testing.T) {
	cam, u, err := parseCamera([]byte("{" + addressFields + `,"rtspPort":8554,"rtspPath":"/live/channel?stream=2","audioEnabled":false}`))
	if err != nil || cam.AudioEnabled || u.String() != "rtsp://192.0.2.10:8554/live/channel?stream=2" {
		t.Fatal("custom stream settings ignored")
	}
	for _, addr := range []string{"192.0.2.10:554", "192.0.2.11:8554"} {
		if _, err := cam.dial(context.Background(), "tcp", addr); err == nil || err.Error() != "unexpected address" {
			t.Fatal("only the configured destination should be allowed")
		}
	}
}

func TestInvalidCamera(t *testing.T) {
	for _, field := range []string{
		`"rtspPort":0`, `"rtspPort":65536`, `"rtspPort":"554"`, `"audioEnabled":"false"`,
		`"rtspPath":"rtsp://other.invalid/live"`, `"rtspPath":"//other.invalid"`, `"rtspPath":"x"`,
		`"rtspPath":"/live#fragment"`, `"rtspPath":"/bad%"`, `"IP":"other.invalid"`, `"MAC":""`,
	} {
		if _, _, err := parseCamera([]byte("{" + addressFields + "," + field + "}")); err == nil {
			t.Errorf("accepted %s", field)
		}
	}
}
