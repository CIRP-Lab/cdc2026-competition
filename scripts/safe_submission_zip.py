"""Phase 2C.1 ZIP extractor with submission metadata and wrapper handling."""
import io
import stat
import struct
import unicodedata
import zipfile
import zlib
from pathlib import Path

MIB = 1 << 20
MAX_UPLOAD = 8 * MIB
MAX_ENTRIES = 10_000
MAX_MEMBER = 32 * MIB
MAX_TOTAL = 128 * MIB
MAX_RATIO = 200


class InvalidArchive(ValueError):
    pass


def check(condition, reason="damaged_zip"):
    if not condition:
        raise InvalidArchive(reason)


def directory(data):
    # Bound metadata before ZipFile allocates a ZipInfo for each central entry.
    end = data.rfind(b"PK\x05\x06", max(0, len(data) - 65557))
    check(data.startswith(b"PK\x03\x04") and 0 < end <= len(data) - 22)
    disk, start_disk, count, total, size, start, comment = struct.unpack_from("<4H2IH", data, end + 4)
    check(end + 22 + comment == len(data) and start + size == end)
    check(disk == start_disk == 0 and count == total and 0 < count <= MAX_ENTRIES, "archive_limits")
    pos = start
    for _ in range(count):
        check(pos + 46 <= end and data[pos:pos + 4] == b"PK\x01\x02")
        pos += 46 + sum(struct.unpack_from("<3H", data, pos + 28))
    check(pos == end)
    return count


def plan(entries, depth):
    seen, declared, result = {}, set(), []
    total = files = 0
    for info in entries:
        name = info.orig_filename
        is_dir = info.is_dir()
        parts = name.removesuffix("/").split("/")
        check(name == info.filename and (name.isascii() or info.flag_bits & 0x800)
              and not any(c in name for c in "\\:\0")
              and not any(ord(c) < 32 for c in name)
              and len(parts) <= 24 and all(p not in ("", ".", "..") and not p.endswith((" ", "."))
                                            for p in parts), "unsafe_name")
        kind = stat.S_IFMT(info.external_attr >> 16)
        check(kind in (0, stat.S_IFDIR if is_dir else stat.S_IFREG)
              and not (info.external_attr & 0x08)
              and (is_dir or not info.external_attr & 0x10), "special_entry")
        check(not info.flag_bits & 1 and info.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED),
              "unsupported_zip")
        metadata = ("__MACOSX" in parts or parts[-1] in (".DS_Store", "Thumbs.db")
                    or parts[-1].startswith("._"))
        check(info.file_size == 0 if is_dir else metadata or name.endswith(".json"), "unexpected_entry")
        for i in range(1, len(parts) + 1):
            spelling = "/".join(parts[:i])
            key = unicodedata.normalize("NFD", spelling).casefold()
            entry = (spelling, i < len(parts) or is_dir)
            check(seen.setdefault(key, entry) == entry, "name_conflict")
        check(key not in declared, "name_conflict")
        declared.add(key)
        total += info.file_size
        files += int(not is_dir and not metadata)
        check(info.file_size <= MAX_MEMBER and total <= MAX_TOTAL
              and info.file_size <= MAX_RATIO * info.compress_size, "archive_limits")
        if not is_dir and not metadata:
            result.append((info, Path(*parts)))
    check(files > 0, "empty_zip")
    if all(len(path.parts) == depth + 1 for _, path in result):
        if len({path.parts[0] for _, path in result}) == 1:
            result = [(info, Path(*path.parts[1:])) for info, path in result]
    return result


def stream_member(data, info, target):
    # ZipExtFile may stop at a falsely small declared size. Check the real end
    # of the DEFLATE stream and CRC, with a fixed output buffer per iteration.
    pos = info.header_offset
    flags, method = struct.unpack_from("<HH", data, pos + 6)
    check(method == info.compress_type and flags == info.flag_bits)
    pos += 30 + sum(struct.unpack_from("<HH", data, pos + 26))
    block = memoryview(data)[pos:pos + info.compress_size]
    check(len(block) == info.compress_size)
    remaining, crc = info.file_size, 0
    if method == zipfile.ZIP_STORED:
        check(len(block) == remaining)
        if target:
            target.write(block)
        check(zlib.crc32(block) == info.CRC)
        return
    decoder = zlib.decompressobj(-15)
    while not decoder.eof:
        out = decoder.decompress(block[:65536], min(65536, remaining + 1))
        consumed = min(len(block), 65536) - len(decoder.unconsumed_tail)
        check((out or consumed or decoder.eof) and len(out) <= remaining)
        remaining -= len(out)
        crc = zlib.crc32(out, crc)
        if target:
            target.write(out)
        block = block[consumed:]
    check(not block and not decoder.unused_data and remaining == 0 and crc == info.CRC)


def extract(data, root, depth):
    check(0 < len(data) <= MAX_UPLOAD, "archive_limits")
    count = directory(data)
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            check(len(archive.infolist()) == count)
            entries = plan(archive.infolist(), depth)
            root.mkdir(mode=0o700)
            for info, path in entries:
                # Let zipfile verify local name, encryption and overlap before reading.
                with archive.open(info):
                    dest = root / path
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    with dest.open("xb") as output:
                        stream_member(data, info, output)
            return len(entries)
    except (zipfile.BadZipFile, NotImplementedError, RuntimeError, UnicodeError,
            zlib.error, struct.error, EOFError, FileExistsError) as exc:
        raise InvalidArchive("damaged_zip") from exc


if __name__ == "__main__":
    import argparse
    import os

    parser = argparse.ArgumentParser(description="Extract submission JSON into a new private directory")
    parser.add_argument("task", choices=("detection", "tracking"))
    parser.add_argument("archive", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        with args.archive.open("rb") as original:
            count = extract(original.read(MAX_UPLOAD + 1), args.destination, 2 if args.task == "detection" else 1)
    except InvalidArchive as error:
        parser.exit(1, f"Extraction failed ({error}). Discard any partial scratch output.\n")
    print(f"Extracted {count} JSON files")
