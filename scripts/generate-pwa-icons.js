// Draw clean, resolution-independent Daily Moriah app icons as PNG files.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

// Find the icon output folder next to the app's other static assets.
const ROOT = path.resolve(__dirname, "..");
const ICON_DIR = path.join(ROOT, "icons");
fs.mkdirSync(ICON_DIR, { recursive: true });

// Check whether a point sits inside a polygon used for the open-book pages.
function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i]; const [xj, yj] = points[j];
    const crosses = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

// Measure a pixel's distance to a line segment for softly edged icon strokes.
function segmentDistance(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1; const dy = y2 - y1;
  const amount = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (x1 + amount * dx), y - (y1 + amount * dy));
}

// Blend a foreground color over the green background using the line coverage.
function blendPixel(buffer, offset, color, opacity) {
  const alpha = Math.max(0, Math.min(1, opacity));
  for (let channel = 0; channel < 3; channel += 1) buffer[offset + channel] = Math.round(buffer[offset + channel] * (1 - alpha) + color[channel] * alpha);
  buffer[offset + 3] = 255;
}

// Calculate CRC-32 values required by the PNG chunk format.
const CRC_TABLE = Array.from({ length: 256 }, (_, number) => {
  let value = number;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

// Pack one PNG chunk with its length, type, data, and checksum.
function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type);
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0); typeBuffer.copy(chunk, 4); data.copy(chunk, 8);
  let crc = 0xffffffff;
  for (const byte of chunk.subarray(4, 8 + data.length)) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  chunk.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 8 + data.length);
  return chunk;
}

// Render one icon size with a dark forest background and a gold open Bible.
function renderPng(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size / 512;
  const leftPage = [[104, 145], [190, 158], [248, 198], [248, 365], [190, 332], [104, 318]];
  const rightPage = [[408, 145], [322, 158], [264, 198], [264, 365], [322, 332], [408, 318]];
  const strokes = [
    [[104, 145], [190, 158]], [[190, 158], [248, 198]], [[248, 198], [248, 365]], [[248, 365], [190, 332]], [[190, 332], [104, 318]], [[104, 318], [104, 145]],
    [[408, 145], [322, 158]], [[322, 158], [264, 198]], [[264, 198], [264, 365]], [[264, 365], [322, 332]], [[322, 332], [408, 318]], [[408, 318], [408, 145]],
    [[126, 215], [195, 225]], [[126, 258], [195, 270]], [[126, 300], [195, 313]], [[386, 215], [317, 225]], [[386, 258], [317, 270]], [[386, 300], [317, 313]]
  ];
  const gold = [232, 196, 120]; const page = [242, 236, 218]; const background = [17, 37, 31];
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      const x = (px + 0.5) / scale; const y = (py + 0.5) / scale; const offset = (py * size + px) * 4;
      const glow = Math.max(0, 1 - Math.hypot(x - 256, y - 235) / 520);
      pixels[offset] = Math.round(background[0] + glow * 9); pixels[offset + 1] = Math.round(background[1] + glow * 17); pixels[offset + 2] = Math.round(background[2] + glow * 12); pixels[offset + 3] = 255;
      if (insidePolygon(x, y, leftPage) || insidePolygon(x, y, rightPage)) blendPixel(pixels, offset, page, 1);
      for (const [[x1, y1], [x2, y2]] of strokes) {
        const radius = x1 === 126 || x1 === 386 ? 4 : 8;
        const coverage = Math.max(0, Math.min(1, radius + 1 - segmentDistance(x, y, x1, y1, x2, y2)));
        if (coverage) blendPixel(pixels, offset, gold, coverage);
      }
    }
  }

  // Prefix each image row with PNG's no-filter marker, then compress the pixels.
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const header = Buffer.alloc(13); header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk("IHDR", header), pngChunk("IDAT", zlib.deflateSync(rows, { level: 9 })), pngChunk("IEND", Buffer.alloc(0))]);
}

// Save the standard Android/PWA raster sizes and the iOS home-screen image.
for (const size of [180, 192, 512]) fs.writeFileSync(path.join(ICON_DIR, `icon-${size}.png`), renderPng(size));
console.log("Created Daily Moriah PWA icons (180, 192, and 512 px).");
