"""Run with the Phase 2C.1 Python and a trusted bridge directory. Synthetic data only."""
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, os.environ["CDC_BRIDGE"])
from test_bridge import synthetic_dataset


def archive(name, payload):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as out:
        out.writestr(name, payload)
    return buffer.getvalue()


class SampleTests(unittest.TestCase):
    def validate(self, task, data, expected, **settings):
        env = dict(CDC_BRIDGE=os.environ["CDC_BRIDGE"], CDC_SOURCE=os.environ["CDC_SOURCE"], **settings)
        result = subprocess.run([sys.executable, "-I", "-B", "scripts/check_sample.py", task],
                                input=data, capture_output=True, env=env, timeout=30, check=True)
        self.assertEqual(result.stdout.strip(), expected.encode())
        self.assertEqual(result.stderr, b"")

    def test_structure(self):
        box = dict(x=1, y=2, width=3, height=4)
        self.validate("detection", archive("sample/001.json", json.dumps([box])), "passed")
        self.validate("tracking", archive("sample.json", json.dumps([dict(image="001.png", track_id=1, bbox=box)])), "passed")
        self.validate("tracking", archive("sample.json", "[{}]"), "tracking")
        self.validate("detection", archive("sample/001.json", "[{}]"), "box")
        self.validate("detection", archive("sample/001.json", "{}"), "list")
        self.validate("detection", archive("extra/sample/001.json", "[]"), "layout")
        self.validate("tracking", archive("sample.json", "["), "json")

    def test_archive(self):
        for data in (b"damage", archive("../unsafe.json", "[]"), archive("a.json", " " * 1000000),
                     archive("a.zip", "[]"), archive("a.json", "[]")[:-3]):
            self.validate("tracking", data, "zip")

    def test_authoritative(self):
        with tempfile.TemporaryDirectory() as root:
            synthetic_dataset(Path(root))
            settings = dict(CDC_DATASET=root, CDC_SPLIT="test", CDC_STRIDE="1")
            packet = [dict(chunk_id="sample", observed_frames=list(range(1, 11)), future_frames=list(range(11, 21)),
                           tracks=[dict(track_id=1, frame10_bbox=dict(x=1,y=1,width=4,height=4),
                                        predicted_centers=[[4, 3]] * 10)])]
            self.validate("prediction", json.dumps(packet).encode(), "passed", **settings)
            self.validate("prediction", b"[]", "passed", **settings)
            self.validate("prediction", b"[]", "unavailable", **{**settings, "CDC_STRIDE":"10"})
            for change in [dict(track_id="bad"),dict(frame10_bbox={}),dict(predicted_centers=[[1,2]]*9)]:
                track = {**packet[0]["tracks"][0], **change}
                self.validate("prediction", json.dumps([dict(packet[0], tracks=[track])]).encode(), "track", **settings)
            self.validate("prediction", json.dumps(packet * 2).encode(), "window", **settings)
            self.validate("prediction", b"{}", "prediction", **settings)
            self.validate("prediction", b"[", "json", **settings)
            self.validate("prediction", b"[]", "unavailable")


if __name__ == "__main__":
    unittest.main()
