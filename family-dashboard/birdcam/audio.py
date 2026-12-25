"""Stream 8 kHz mono G.711 stdin to AAC-LC ADTS stdout using the Pi's GStreamer."""
import ctypes as c
import sys


def main():
    decoder = {'pcmu': 'mulaw', 'pcma': 'alaw'}[sys.argv[1]]
    pipeline = (
        'fdsrc fd=0 blocksize=512 ! audioparse format={0} rate=8000 channels=1 ! {0}dec ! '
        'audioconvert ! audioresample ! audio/x-raw,rate=16000,channels=1,format=S16LE ! '
        'voaacenc bitrate=32000 ! aacparse ! audio/mpeg,mpegversion=4,stream-format=adts ! '
        'fdsink fd=1 sync=false'
    ).format(decoder).encode('ascii')
    gst = c.CDLL('libgstreamer-1.0.so.0')
    ptr = c.c_void_p
    gst.gst_init(None, None)
    gst.gst_parse_launch.argtypes = [c.c_char_p, c.POINTER(ptr)]
    gst.gst_parse_launch.restype = ptr
    gst.gst_element_get_bus.argtypes = [ptr]
    gst.gst_element_get_bus.restype = ptr
    gst.gst_element_set_state.argtypes = [ptr, c.c_int]
    gst.gst_bus_timed_pop_filtered.argtypes = [ptr, c.c_uint64, c.c_uint]
    gst.gst_bus_timed_pop_filtered.restype = ptr
    error = ptr()
    graph = gst.gst_parse_launch(pipeline, c.byref(error))
    if error or not graph:
        return 1
    bus = gst.gst_element_get_bus(graph)
    if not gst.gst_element_set_state(graph, 4):  # PLAYING
        return 1
    gst.gst_bus_timed_pop_filtered(bus, 2**64 - 1, 1 | 2)  # EOS or ERROR
    gst.gst_element_set_state(graph, 1)  # NULL
    return 0


if __name__ == '__main__':
    sys.exit(main())
