import { crc32 } from "node:zlib";

// A single stored entry, with optional JSON whitespace padding for exact boundary sizes.
export function syntheticArchive(path: string, totalBytes?: number) {
  const name = Buffer.from(path, "ascii");
  const sample = Buffer.from('{"synthetic":true}');
  const overhead = 30 + 46 + 22 + name.length * 2;
  const contents = Buffer.alloc(totalBytes === undefined ? sample.length : totalBytes - overhead, 32);
  sample.copy(contents);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(33, 12); // 1980-01-01
  local.writeUInt32LE(crc32(contents), 14);
  local.writeUInt32LE(contents.length, 18);
  local.writeUInt32LE(contents.length, 22);
  local.writeUInt16LE(name.length, 26);
  const directory = Buffer.alloc(46);
  directory.writeUInt32LE(0x02014b50);
  directory.writeUInt16LE(20, 4);
  local.copy(directory, 6, 4);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(directory.length + name.length, 12);
  end.writeUInt32LE(local.length + name.length + contents.length, 16);
  return Buffer.concat([local, name, contents, directory, name, end]);
}
