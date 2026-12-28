// Minimal PPM (P3, ASCII) -> PNG converter, written from scratch against the
// PNG spec. Uses only node:zlib for the deflate stream.

import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let n = 0; n < buffer.length; n++) {
    let c = (crc ^ buffer[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

export function encodePng(width, height, rgb) {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type: none
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter method
  ihdr[12] = 0; // interlace

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function parsePpm(text) {
  const withoutComments = text.replace(/^#.*$/gm, '');
  const tokens = withoutComments.split(/\s+/).filter((t) => t.length > 0);
  let p = 0;
  const magic = tokens[p++];
  if (magic !== 'P3') throw new Error(`unsupported PPM format ${magic} (only P3 is supported)`);
  const width = Number(tokens[p++]);
  const height = Number(tokens[p++]);
  const maxValue = Number(tokens[p++]);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error('invalid PPM dimensions');
  }
  if (maxValue !== 255) throw new Error(`unsupported PPM max value ${maxValue}`);
  const rgb = Buffer.alloc(width * height * 3);
  // Index into the token array instead of shift(): shift() is O(n) and made
  // this function quadratic (a 440x330 image took over a minute to parse).
  for (let i = 0; i < rgb.length; i++) {
    const v = Number(tokens[p++]);
    if (!Number.isInteger(v) || v < 0 || v > 255) throw new Error(`invalid sample at index ${i}`);
    rgb[i] = v;
  }
  return { width, height, rgb };
}

export function ppmToPng(inputPath, outputPath) {
  const ppm = parsePpm(readFileSync(inputPath, 'utf8'));
  writeFileSync(outputPath, encodePng(ppm.width, ppm.height, ppm.rgb));
  return ppm;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/ppm2png.mjs')) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) {
    console.error('usage: node tools/ppm2png.mjs input.ppm output.png');
    process.exit(1);
  }
  const ppm = ppmToPng(input, output);
  console.log(`wrote ${output} (${ppm.width}x${ppm.height})`);
}
