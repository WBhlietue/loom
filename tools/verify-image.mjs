// Verifies the PNG produced by tools/ppm2png.mjs:
//   * checks the PNG signature, chunk structure and CRCs
//   * inflates IDAT and un-filters scanlines
//   * checks that every pixel equals the source PPM
//   * prints basic image statistics and an ASCII luminance preview
//
// usage: node tools/verify-image.mjs input.ppm output.png [--preview]

import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { parsePpm } from './ppm2png.mjs';

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let n = 0; n < buffer.length; n++) {
    let c = (crc ^ buffer[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function decodePng(buffer) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buffer.subarray(0, 8).equals(signature)) throw new Error('bad PNG signature');

  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idatParts = [];
  let sawEnd = false;

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    const storedCrc = buffer.readUInt32BE(offset + 8 + length);
    const actualCrc = crc32(buffer.subarray(offset + 4, offset + 8 + length));
    if (storedCrc !== actualCrc) throw new Error(`CRC mismatch in chunk ${type}`);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8) throw new Error('only 8-bit PNGs are supported');
      colorType = data[9];
      if (colorType !== 2) throw new Error('only truecolor PNGs are supported');
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      sawEnd = true;
      break;
    }
  }
  if (!sawEnd) throw new Error('missing IEND chunk');

  const raw = inflateSync(Buffer.concat(idatParts));
  const stride = width * 3;
  if (raw.length !== (stride + 1) * height) throw new Error('unexpected inflated size');

  const rgb = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter !== 0) throw new Error(`unsupported PNG filter ${filter} on row ${y}`);
    raw.copy(rgb, y * stride, y * (stride + 1) + 1, (y + 1) * (stride + 1));
  }
  return { width, height, rgb };
}

function asciiPreview(rgb, width, height, columns = 88) {
  const rows = Math.max(1, Math.round((columns * height) / width / 2.1));
  const chars = ' .:-=+*#%@';
  const out = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < columns; c++) {
      const x = Math.min(width - 1, Math.floor(((c + 0.5) / columns) * width));
      const y = Math.min(height - 1, Math.floor(((r + 0.5) / rows) * height));
      const i = (y * width + x) * 3;
      const lum = (0.2126 * rgb[i] + 0.7152 * rgb[i + 1] + 0.0722 * rgb[i + 2]) / 255;
      line += chars[Math.min(chars.length - 1, Math.floor(lum * chars.length))];
    }
    out.push(line);
  }
  return out.join('\n');
}

const [ppmPath, pngPath, ...flags] = process.argv.slice(2);
if (!ppmPath || !pngPath) {
  console.error('usage: node tools/verify-image.mjs input.ppm output.png [--preview]');
  process.exit(1);
}

const ppm = parsePpm(readFileSync(ppmPath, 'utf8'));
const png = decodePng(readFileSync(pngPath));

if (ppm.width !== png.width || ppm.height !== png.height) {
  throw new Error(`dimension mismatch: ppm ${ppm.width}x${ppm.height}, png ${png.width}x${png.height}`);
}
if (!ppm.rgb.equals(png.rgb)) throw new Error('pixel data mismatch between PPM and PNG');

let min = 255;
let max = 0;
const colors = new Set();
let sumR = 0;
let sumG = 0;
let sumB = 0;
for (let i = 0; i < png.rgb.length; i += 3) {
  const r = png.rgb[i];
  const g = png.rgb[i + 1];
  const b = png.rgb[i + 2];
  colors.add((r << 16) | (g << 8) | b);
  sumR += r;
  sumG += g;
  sumB += b;
  const lum = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  if (lum < min) min = lum;
  if (lum > max) max = lum;
}

const pixels = png.width * png.height;
console.log(`PNG verified: ${png.width}x${png.height}, ${pixels} pixels, all equal to the source PPM`);
console.log(`distinct colours: ${colors.size}, luminance range: ${min}..${max}`);
console.log(`mean RGB: ${(sumR / pixels).toFixed(1)}, ${(sumG / pixels).toFixed(1)}, ${(sumB / pixels).toFixed(1)}`);

if (flags.includes('--preview')) {
  console.log('\n' + asciiPreview(png.rgb, png.width, png.height));
}
