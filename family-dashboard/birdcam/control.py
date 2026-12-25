"""One bounded Birdcam request. Compatible with the Pi's Python 3.4."""
import base64
import datetime
import hashlib
import http.client
import json
import os
import sys
import tempfile
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape

DIRECTORY = os.path.expanduser('~/.config/familie-birdcam')
VIEWS = os.path.join(DIRECTORY, 'positions.json')
PTZ = 'http://www.onvif.org/ver20/ptz/wsdl'
SCHEMA = 'http://www.onvif.org/ver10/schema'
WSS = 'http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-'
# On this Birdcam, increasing ONVIF pan moves the view to the left.
STEPS = {'Left': (.036, 0), 'Right': (-.036, 0), 'Up': (0, .08), 'Down': (0, -.08)}


def read(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def b64(value):
    return base64.b64encode(value).decode('ascii')


def envelope(operation, body, account):
    nonce = os.urandom(18)
    created = datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')
    # ONVIF UsernameToken PasswordDigest, never send a plaintext password.
    digest = b64(hashlib.sha1(nonce + created.encode() + account['password'].encode()).digest())
    return ("""<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"
        xmlns:w="{wss}wssecurity-secext-1.0.xsd" xmlns:u="{wss}wssecurity-utility-1.0.xsd"
        xmlns:t="{ptz}" xmlns:tt="{schema}">
        <s:Header><w:Security s:mustUnderstand="1"><w:UsernameToken>
        <w:Username>{username}</w:Username>
        <w:Password Type="{wss}username-token-profile-1.0#PasswordDigest">{digest}</w:Password>
        <w:Nonce EncodingType="{wss}soap-message-security-1.0#Base64Binary">{nonce}</w:Nonce>
        <u:Created>{created}</u:Created></w:UsernameToken></w:Security></s:Header>
        <s:Body><t:{op}><t:ProfileToken>profile_1</t:ProfileToken>{body}</t:{op}></s:Body>
        </s:Envelope>""".format(wss=WSS, ptz=PTZ, schema=SCHEMA, op=operation, body=body,
                               username=escape(account['username']), nonce=b64(nonce),
                               digest=digest, created=created)).encode('utf-8')


def call(operation, body=''):
    cam = read('camera.json')
    conn = http.client.HTTPConnection(cam['IP'], 2020, timeout=2)
    try:
        conn.connect()
        with open('/proc/net/arp') as arp:
            if not any(len(r) == 6 and r[0] == cam['IP'] and r[3].lower() == cam['MAC'].lower()
                       for r in (line.split() for line in arp)):
                raise ValueError('Camera identity changed')
        payload = envelope(operation, body, read(os.path.join(DIRECTORY, 'account.json')))
        typ = 'application/soap+xml; charset=utf-8; action="{}/{}"'.format(PTZ, operation)
        conn.request('POST', '/onvif/ptz_service', payload, {'Content-Type': typ})
        res = conn.getresponse()
        if res.status != 200:
            raise ValueError('Camera unavailable')
        xml = ET.fromstring(res.read(65536))
        if xml.find('.//{%s}%sResponse' % (PTZ, operation)) is None:
            raise ValueError('Unexpected response')
        return xml
    finally:
        conn.close()


def position():
    pt = call('GetStatus').find('.//{%s}Position/{%s}PanTilt' % (SCHEMA, SCHEMA))
    xy = [float(pt.get(k)) for k in ('x', 'y')]
    if not all(-1 <= v <= 1 for v in xy):
        raise ValueError('Invalid position')
    return xy


def move(x, y):
    if not (-1 <= x <= 1 and -1 <= y <= 1):
        raise ValueError('Invalid coordinates')
    call('AbsoluteMove', '<t:Position><tt:PanTilt x="{}" y="{}"/></t:Position>'.format(x, y))


def save(data):
    with tempfile.NamedTemporaryFile(dir=DIRECTORY, delete=False, mode='w') as f:
        json.dump(data, f)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, VIEWS)


def control(req):
    action = req['action']
    if action in STEPS:
        dx, dy = STEPS[action]
        start = position()
        end = [max(-1, min(1, v + step)) for v, step in zip(start, (dx, dy))]
        if end == start:
            return {'limit': True}
        move(*end)
        return {'moved': True}

    state = read(VIEWS) if os.path.exists(VIEWS) else {'revision': 0, 'views': {}}
    views = state['views']
    if action != 'list':
        if req['revision'] != state['revision']:
            return {'error': 'stale'}
        slot = str(req['slot'])
        if slot not in '12345678' or len(slot) != 1:
            raise ValueError('Invalid slot')
        if action == 'recall':
            view = views[slot]
            move(*view['xy'])
            return {'zoom': view['zoom']}
        if action == 'delete':
            del views[slot]
        elif action == 'save':
            name = req['name'].strip() or 'Position ' + slot
            if len(name) > 24 or not name.isprintable() or req['zoom'] not in (1, 1.5, 2, 2.5, 3, 3.5, 4):
                raise ValueError('Invalid view')
            views[slot] = {'name': name, 'zoom': req['zoom'], 'xy': position()}
        else:
            raise ValueError('Invalid action')
        state['revision'] += 1
        save(state)
    return {'revision': state['revision'], 'views': {
        k: {'name': v['name'], 'zoom': v['zoom']} for k, v in views.items()}}


if __name__ == '__main__':
    try:
        print(json.dumps(control(json.loads(sys.stdin.buffer.read(1024).decode('utf-8')))))
    except Exception:
        print('{"error":"unavailable"}')
