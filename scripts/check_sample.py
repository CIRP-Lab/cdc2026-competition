"""Private child process. Reads one original on stdin. Emits a fixed result code only."""
import math
import os
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace

sys.path.insert(0, os.environ["CDC_BRIDGE"])
import bridge
import safe_zip


def valid_box(box):
    if not isinstance(box, dict):
        return False
    values = [box.get(k) for k in ("x", "y", "width", "height")]
    if not all(type(v) in (int, float) and math.isfinite(v) for v in values):
        return False
    x, y, w, h = values
    return (x >= 0 and y >= 0 and w > 0 and h > 0 and x+w > x and y+h > y
            and all(math.isfinite(v) for v in (x+w, y+h, w*h)) and w*h > 0)


def structural(task, data, root):
    try:
        safe_zip.extract(data, root)
    except safe_zip.InvalidArchive:
        return "zip"
    for file in root.rglob("*.json"):
        if file.is_dir():
            continue
        if len(file.relative_to(root).parts) != (2 if task == "detection" else 1) or file.name == ".json":
            return "layout"
        records = bridge.parse(file.read_bytes())
        if not isinstance(records, list):
            return "list"
        for record in records:
            if task == "tracking":
                if (not isinstance(record, dict) or type(record.get("track_id")) is not int
                        or not isinstance(record.get("image"), str) or not record["image"].strip()):
                    return "tracking"
                record = record.get("bbox")
            if not valid_box(record):
                return "box"
    return "passed"


def check(task):
    bridge.controls()
    data = sys.stdin.buffer.read(safe_zip.MAX_UPLOAD + 1)
    if not 0 < len(data) <= safe_zip.MAX_UPLOAD:
        return "unavailable"
    with tempfile.TemporaryDirectory() as directory:
        base = Path(directory)
        if task in ("tracking", "detection"):
            return structural(task, data, base / "members")
        if task != "prediction":
            return "unavailable"
        bridge.parse(data)
        if not all(os.environ.get(k) for k in ("CDC_DATASET", "CDC_SPLIT", "CDC_STRIDE")):
            return "unavailable"
        args = SimpleNamespace(mode="verify", task="prediction", source=Path(os.environ["CDC_SOURCE"]),
                               dataset=Path(os.environ["CDC_DATASET"]), split=os.environ["CDC_SPLIT"],
                               stride=int(os.environ["CDC_STRIDE"]), out=base / "normalized")
        if args.stride != 1 or args.split not in bridge.SPLITS or not args.dataset.is_absolute():
            return "unavailable"
        args.out.mkdir()
        original = base / "original.json"
        original.write_bytes(data)
        try:
            result = bridge.invoke(args, base, original, {})
            return "passed" if result == "format_verified" else "unavailable"
        except bridge.Failure as error:
            if error.status != "structural_rejection":
                return "unavailable"
            if error.code in ("observed_frames", "future_frames", "unknown_window", "duplicate_window"):
                return "window"
            if error.code in ("track_fields", "track_id", "frame10_bbox", "trajectory_length", "centerpoint", "tracks"):
                return "track"
            return "prediction"


if __name__ == "__main__":
    os.umask(0o077)
    try:
        print(check(sys.argv[1]))
    except (ValueError, OverflowError, RecursionError):
        print("json")
    except Exception:
        print("unavailable")
