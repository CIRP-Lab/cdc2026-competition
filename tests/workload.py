"""Generate only synthetic submissions outside the checkout. Run from the portal root."""
import hashlib
import json
import os
from pathlib import Path
import random
import resource
import subprocess
import sys
import time
import zipfile


def pack(value):
    return json.dumps(value, separators=(",", ":")).encode()


def measure(task, path, size):
    original = path.read_bytes()
    if len(original) > 8388608:
        print(path.name, size, len(original), "over limit")
        return
    start = time.monotonic()
    usage = resource.getrusage(resource.RUSAGE_CHILDREN)
    result = subprocess.run([sys.executable, "-I", "-B", "scripts/check_sample.py", task],
                            input=original, capture_output=True, check=True, timeout=225)
    elapsed = time.monotonic() - start
    end = resource.getrusage(resource.RUSAGE_CHILDREN)
    cpu = end.ru_utime + end.ru_stime - usage.ru_utime - usage.ru_stime
    print(path.name, size, len(original), result.stdout.strip().decode(), round(elapsed, 3),
          round(cpu, 3), end.ru_maxrss, flush=True)
    assert hashlib.sha256(original).digest() == hashlib.sha256(path.read_bytes()).digest()
    assert result.stdout.strip() == b"passed"


def run():
    root = Path(os.environ["CDC_DATASET"]).resolve()
    if Path.cwd() in root.parents or root == Path.cwd():
        raise ValueError("Use a new synthetic location outside the checkout")
    root.mkdir(mode=0o700)
    chunks = []
    for i, n in enumerate((75, 72, 43, 46, 31, 73), 1):
        name = f"demo{i}"
        frames = [dict(number=j, image=f"{j:08}.png") for j in range(1, n+1)]
        chunks.append(dict(chunk_id=name, split="test", path="test/"+name, frames=frames,
                           frame_count=n, source="invented", recording_id=name, track_ids=[]))
    (root/"manifest.json").write_bytes(pack(dict(schema_version=1, fps=30, chunks=chunks)))
    for count in (10, 20, 40, 60, 80):
        rng = random.Random(100+count)
        rows = []
        with zipfile.ZipFile(root/f"d{count}.zip","w",8) as detection, zipfile.ZipFile(root/f"t{count}.zip","w",8) as tracking:
            for chunk in chunks:
                name = chunk["chunk_id"]
                records, frames = [], []
                for frame in chunk["frames"]:
                    boxes = [dict(x=rng.random()*600, y=rng.random()*400, width=5+rng.random()*20,
                                  height=5+rng.random()*20) for _ in range(count)]
                    frames.append(boxes)
                    detection.writestr(name+"/"+frame["image"][:-4]+".json", pack(boxes))
                    records.extend(dict(image=frame["image"], track_id=i, bbox=b) for i,b in enumerate(boxes))
                tracking.writestr(name+".json", pack(records))
                for f in range(len(frames)-19):
                    tracks = [dict(track_id=j, frame10_bbox=b,
                                   predicted_centers=[[rng.random()*620,rng.random()*420] for _ in range(10)])
                              for j,b in enumerate(frames[f+9])]
                    rows.append(dict(chunk_id=name, observed_frames=list(range(f+1,f+11)),
                                     future_frames=list(range(f+11,f+21)), tracks=tracks))
            assert len(rows) == 226
        for task, archive in (("detection",detection),("tracking",tracking)):
            measure(task, Path(archive.filename), sum(o.file_size for o in archive.infolist()))
        data = pack(rows)
        original = root/f"p{count}.json"
        original.write_bytes(data)
        measure("prediction", original, len(data))
        if count == 80:
            # Independent compact fixture for transport stress. Never normalize an upload.
            compact = pack(json.loads(data, parse_float=lambda x: round(float(x), 3)))
            path = root/"compact.json"
            path.write_bytes(compact)
            measure("prediction", path, len(compact))


if __name__ == "__main__":
    run()
