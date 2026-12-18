/**
 * Zero-dependency RGBA PNG & ICO icon generator for Tauri v2 builds.
 * Generates crisp rounded blue-gradient DLForge app icons in src-tauri/icons/.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(__dirname, "../src-tauri/icons");

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function insideRoundedRect(x, y, size, margin, radius) {
  const min = margin;
  const max = size - margin;
  if (x < min || x >= max || y < min || y >= max) return false;
  const innerMin = min + radius;
  const innerMax = max - radius;
  if (x >= innerMin && x < innerMax) return true;
  if (y >= innerMin && y < innerMax) return true;
  const cx = x < innerMin ? innerMin : innerMax;
  const cy = y < innerMin ? innerMin : innerMax;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function insideArrowGlyph(nx, ny) {
  // Normalized coordinates nx, ny in [0, 1]
  // Vertical shaft
  if (nx >= 0.43 && nx <= 0.57 && ny >= 0.22 && ny <= 0.56) return true;
  // Arrow head triangle pointing down
  if (ny >= 0.48 && ny <= 0.68) {
    const progress = (0.68 - ny) / 0.20; // 0 at tip (0.68), 1 at base (0.48)
    const halfWidth = 0.03 + progress * 0.21;
    if (Math.abs(nx - 0.5) <= halfWidth) return true;
  }
  // Bottom tray bar
  if (nx >= 0.28 && nx <= 0.72 && ny >= 0.73 && ny <= 0.80) return true;
  return false;
}

function renderRgbaPng(size) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  const margin = Math.round(size * 0.06);
  const radius = Math.round(size * 0.22);

  for (let y = 0; y < size; y++) {
    const rowOffset = y * stride;
    raw[rowOffset] = 0; // PNG filter type 0
    for (let x = 0; x < size; x++) {
      const px = rowOffset + 1 + x * 4;
      if (!insideRoundedRect(x + 0.5, y + 0.5, size, margin, radius)) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;
      if (insideArrowGlyph(nx, ny)) {
        raw[px] = 255;
        raw[px + 1] = 255;
        raw[px + 2] = 255;
        raw[px + 3] = 255;
      } else {
        // Smooth blue gradient (#3B82F6 -> #1D4ED8)
        const t = (nx * 0.35 + ny * 0.65);
        raw[px] = Math.round(59 * (1 - t) + 29 * t);
        raw[px + 1] = Math.round(130 * (1 - t) + 78 * t);
        raw[px + 2] = Math.round(246 * (1 - t) + 216 * t);
        raw[px + 3] = 255;
      }
    }
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function wrapPngAsIco(png256) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(1, 4); // 1 image
  header[6] = 0; // 256px width
  header[7] = 0; // 256px height
  header[8] = 0;
  header[9] = 0;
  header.writeUInt16LE(1, 10); // planes
  header.writeUInt16LE(32, 12); // 32 bpp
  header.writeUInt32LE(png256.length, 14);
  header.writeUInt32LE(22, 18);
  return Buffer.concat([header, png256]);
}

fs.mkdirSync(iconsDir, { recursive: true });

const targets = [
  ["32x32.png", 32],
  ["128x128.png", 128],
  ["128x128@2x.png", 256],
  ["icon.png", 512],
];

for (const [name, size] of targets) {
  const targetPath = path.join(iconsDir, name);
  if (!fs.existsSync(targetPath)) {
    fs.writeFileSync(targetPath, renderRgbaPng(size));
  }
}

const icoPath = path.join(iconsDir, "icon.ico");
if (!fs.existsSync(icoPath)) {
  fs.writeFileSync(icoPath, wrapPngAsIco(renderRgbaPng(256)));
}
