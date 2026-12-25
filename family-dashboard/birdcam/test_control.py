import os
import unittest
from unittest.mock import patch, mock_open
from xml.etree import ElementTree as ET

import control


EXAMPLE = control.read(os.path.join(os.path.dirname(__file__), 'camera.example.json'))
ADDRESS = {key: EXAMPLE[key] for key in ('IP', 'MAC')}


class CameraControls(unittest.TestCase):
    def test_existing_installation(self):
        for key, value in control.camera_settings(ADDRESS).items():
            self.assertEqual(value, EXAMPLE[key])

    def test_invalid_settings(self):
        for key, values in {
            'IP': ['other.invalid'], 'MAC': [''],
            'onvifPort': [True, 0, 65536, '80'],
            'onvifPath': ['//other.invalid', 'http://other.invalid/', '/ptz\r\n'],
            'profileToken': ['', '\n'], 'panStep': [0, -2, True], 'tiltStep': [float('nan'), 2]
        }.items():
            for value in values:
                with self.assertRaises(ValueError):
                    control.camera_settings(dict(ADDRESS, **{key: value}))

    @patch.object(control, 'move')
    @patch.object(control, 'position', return_value=[.9, 0])
    @patch.object(control, 'read', return_value=dict(ADDRESS, panStep=-.2, tiltStep=-.1))
    def test_signed_steps_and_limits(self, read, position, move):
        for direction, expected in [('Left', (.7, 0)), ('Right', (1, 0)), ('Up', (.9, -.1)), ('Down', (.9, .1))]:
            control.control({'action': direction})
            move.assert_called_with(position.call_args[0][0], *expected)

    @patch.object(control.http.client, 'HTTPConnection')
    def test_custom_onvif(self, connection):
        cam = control.camera_settings(dict(ADDRESS, onvifPort=8080, onvifPath='/ptz', profileToken='a<&b'))
        response = connection.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = ('<r xmlns:t="%s"><t:GetStatusResponse/></r>' % control.PTZ).encode()
        arp = '%s 0x1 0x2 %s * eth0\n' % (cam['IP'], cam['MAC'])
        with patch('builtins.open', mock_open(read_data=arp)), patch.object(
                control, 'read', return_value=dict(username='example', password='')):
            control.call(cam, 'GetStatus')
        connection.assert_called_once_with(cam['IP'], 8080, timeout=2)
        method, path, body, headers = connection.return_value.request.call_args[0]
        self.assertEqual((method, path), ('POST', '/ptz'))
        self.assertEqual(ET.fromstring(body).find('.//{%s}ProfileToken' % control.PTZ).text, 'a<&b')


if __name__ == '__main__':
    unittest.main()
