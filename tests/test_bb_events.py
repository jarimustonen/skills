"""Synthetic replays only. Run with python3 tests/test_bb_events.py."""
import json
from pathlib import Path
import subprocess as sp
import sys
import tempfile
import unittest


BB = Path(__file__).resolve().parents[1] / 'skills/back-to-bug/scripts/bb.py'


def box(x, y, condition, w=160, h=44):
    return f"drawbox=x={x}:y={y}:w={w}:h={h}:color=white:t=fill:enable='{condition}'"


class Replay(unittest.TestCase):
    def analyze(self, *filters, limit=2):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.clip = Path(temp.name) / 'screen replay.mp4'
        source = ','.join(('color=black:s=640x360:r=30:d=6', *filters))
        sp.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', source, '-fps_mode', 'vfr',
                '-c:v', 'mpeg4', '-q:v', '2', str(self.clip)], check=True)
        return json.loads(sp.check_output([sys.executable, str(BB), 'events', str(self.clip),
                                           '--limit', str(limit), '--json']))

    def test_overview_covers_short_clip_including_static_defect(self):
        self.analyze(box(40, 20, '1', 20, 300), box(400, 40, 'gte(t,5)'))
        jpg = sp.check_output([sys.executable, str(BB), 'overview', str(self.clip)])
        pixels = sp.check_output(['ffmpeg', '-v', 'error', '-i', '-', '-pix_fmt', 'gray',
                                  '-f', 'rawvideo', '-'], input=jpg)
        self.assertEqual(len(pixels), 1280 * 900)
        for n in range(20):
            offset = (n // 4 * 180 + 30) * 1280 + n % 4 * 320
            self.assertGreater(pixels[offset + 25], 180)
        self.assertLess(pixels[30 * 1280 + 220], 60)
        self.assertGreater(pixels[offset + 220], 180)

    def test_quiet_cursor_and_full_screen_motion(self):
        self.assertEqual(self.analyze(box(40, 40, 'mod(n,2)', 12, 16),
                                      box(0, 0, 'between(n,70,80)', 640, 360)), [])

    def test_one_frame_flash_with_variable_timing(self):
        event, = self.analyze(box(200, 220, 'eq(n,101)'), "select='gte(n,90)+not(mod(n,3))'")
        self.assertAlmostEqual(event['onset'], 101 / 30, places=4)
        self.assertTrue(event['returned'])
        w, h, x, y = event['crop']
        self.assertTrue(x <= 200 and y <= 220 and x + w >= 360 and y + h >= 264)
        self.assertLess(w * h, 640 * 360 / 2)
        for label in ('before', 'during', 'after'):
            png = sp.check_output([sys.executable, str(BB), 'frame', str(self.clip),
                                   str(event['frames'][label]), '--crop', *map(str, event['crop'])])
            pixels = sp.check_output(['ffmpeg', '-v', 'error', '-i', '-', '-pix_fmt', 'gray',
                                      '-f', 'rawvideo', '-'], input=png)
            self.assertEqual(max(pixels) > 180, label == 'during')

    def test_recency_and_repeated_blink(self):
        filters = [box(20, 20, 'lt(mod(n,12),6)*gte(n,6)'), box(200, 150, 'between(n,20,45)'),
                   box(480, 300, 'between(n,120,128)'), box(0, 320, 'eq(n,120)', 12, 16)]
        events = self.analyze(*filters)
        self.assertEqual([round(e['onset'], 2) for e in events], [4, 0.67])
        self.assertEqual(self.analyze(*filters, limit=1), events[:1])

    def test_no_invented_return_at_end(self):
        event, = self.analyze(box(0, 0, 'gte(n,120)'))
        self.assertFalse(event['returned'])
        self.assertNotIn('after', event['frames'])


if __name__ == '__main__':
    unittest.main()
