"""Relay G100 H.264 and optional AAC on demand. The live window stays in RAM."""
import json
import os
import select
import signal
import socket
import subprocess as sp
import sys
import tempfile
from urllib.parse import quote, urlunsplit

def source():
    with open('live/camera.json') as f:
        cfg = json.load(f)
    ip, port = cfg['IP'], int(cfg['rtspPort'])
    with socket.create_connection((ip, port), timeout=5):
        with open('/proc/net/arp') as f:
            if not any(row[0] == ip and row[3].lower() == cfg['MAC'].lower()
                       for row in map(str.split, f) if len(row) == 6):
                raise ValueError('Camera identity changed')
    with open('live/.config/familie-birdcam/account.json') as f:
        auth = json.load(f)
    path = cfg['rtspPath']
    if path not in ('/ch1','/ch2','/ch3'):
        raise ValueError('Unexpected channel')
    authority = '{}:{}@{}:{}'.format(quote(auth['Username'],safe=''),
        quote(auth['Password'],safe=''),ip,port)
    url = urlunsplit(('rtsp',authority,path,'',''))
    return ("ffconcat version 1.0\nfile '" + url + "'\n").encode()

def live():
    config = source()
    with tempfile.TemporaryDirectory(prefix='have-live-',dir='/dev/shm') as folder:
        # Send the URL over stdin. Never expose it in argv or FFmpeg logs.
        args = ['./ffmpeg','-nostdin','-loglevel','quiet','-protocol_whitelist',
                'pipe,rtsp,tcp,udp,rtp','-f','concat','-safe','0','-i','pipe:0',
                '-map','0:v:0','-map','0:a:0?','-c','copy','-f','hls','-hls_time','2',
                '-hls_list_size','5','-hls_flags','delete_segments+temp_file',
                '-hls_segment_filename',folder+'/part%d.ts',folder+'/index.m3u8']
        child = sp.Popen(args,stdin=sp.PIPE,stdout=sp.DEVNULL,stderr=sp.DEVNULL)
        try:
            child.stdin.write(config)
            child.stdin.close()
            print(folder,flush=True)
            while child.poll() is None:
                if select.select([sys.stdin],[],[],1)[0]:
                    return
        finally:
            if child.poll() is None:
                child.terminate()
                try:
                    child.wait(timeout=2)
                except sp.TimeoutExpired:
                    child.kill()
                    child.wait()

if __name__ == '__main__':
    os.umask(0o077)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    live()
