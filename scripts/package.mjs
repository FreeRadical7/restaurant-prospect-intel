// `npm run package`: builds dist/Restaurant Prospect Intel.zip, the local app to send to someone on a Mac or Windows PC.
// Holds what the app runs and nothing else (no node_modules, tests or dev files). The zip records Unix permissions, so the
// Mac launcher and Node installer unzip as executable: a Mac user double-clicks the launcher, with no chmod step.
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NAME = "Restaurant Prospect Intel";
const OUT = path.join(ROOT, "dist", `${NAME}.zip`);
// Folders are taken whole; files one by one.
const INCLUDE = ["index.html", "css", "js", "app", "scripts/serve.mjs", "package.json", "package-lock.json", "README.md",
  `Start ${NAME}.cmd`, `Start ${NAME}.command`];
const EXECUTABLE = new Set([`Start ${NAME}.command`, "app/install-node.sh"]);

async function filesIn(rel){
  const stat = await fs.stat(path.join(ROOT, rel));
  if (!stat.isDirectory()) return [rel];
  const out = [];
  for (const entry of await fs.readdir(path.join(ROOT, rel))) out.push(...await filesIn(`${rel}/${entry}`));
  return out;
}

const CRC_TABLE = Array.from({length: 256}, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf){
  let c = 0xFFFFFFFF;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// DOS date and time, as zip headers store them.
function dosTime(d){
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

// A plain zip (deflate, no zip64). "Made by Unix" plus the mode in the external attributes is what makes
// macOS Archive Utility and unzip restore each file's permissions.
function zip(entries){
  const parts = [], central = [];
  let offset = 0;
  const {time, date} = dosTime(new Date());
  for (const {name, data, mode} of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const packed = zlib.deflateRawSync(data, {level: 9});
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);        // version needed
    local.writeUInt16LE(0x0800, 6);    // UTF-8 names
    local.writeUInt16LE(8, 8);         // deflate
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    parts.push(local, nameBuf, packed);

    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE((3 << 8) | 20, 4); // made by Unix, zip 2.0
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt16LE(8, 10);
    dir.writeUInt16LE(time, 12);
    dir.writeUInt16LE(date, 14);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(packed.length, 20);
    dir.writeUInt32LE(data.length, 24);
    dir.writeUInt16LE(nameBuf.length, 28);
    dir.writeUInt32LE(((0o100000 | mode) << 16) >>> 0, 38); // regular file + permissions
    dir.writeUInt32LE(offset, 42);
    central.push(dir, nameBuf);
    offset += local.length + nameBuf.length + packed.length;
  }
  const dirSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dirSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}

const files = (await Promise.all(INCLUDE.map(filesIn))).flat().sort();
const entries = await Promise.all(files.map(async rel => {
  let data = await fs.readFile(path.join(ROOT, rel));
  // Shell scripts must have Unix line endings to run on a Mac, whatever the checkout used.
  if (/\.(command|sh)$/.test(rel)) data = Buffer.from(data.toString("utf8").replace(/\r\n/g, "\n"));
  return {name: `${NAME}/${rel}`, data, mode: EXECUTABLE.has(rel) ? 0o755 : 0o644};
}));
await fs.mkdir(path.dirname(OUT), {recursive: true});
await fs.writeFile(OUT, zip(entries));
console.log(`Wrote ${path.relative(ROOT, OUT)} (${entries.length} files, ${Math.round((await fs.stat(OUT)).size / 1024)} KB).`);
