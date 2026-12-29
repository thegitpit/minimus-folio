// Browser-safe checks of logo image structure. These read headers and chunk layout.
// They do not decode pixels. Keep Node imports out of this file.

export const LOGO_LIMITS = Object.freeze({
  bytes: 1024 * 1024,
  side: 2048,
  pixels: 4_000_000,
});

export const LOGO_TYPES = Object.freeze({
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
});

const view = (bytes) => (bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []));
const ascii = (b, at, length) => String.fromCharCode(...b.subarray(at, at + length));
const u16be = (b, at) => (b[at] << 8) | b[at + 1];
const u16le = (b, at) => b[at] | (b[at + 1] << 8);
const u24le = (b, at) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
const u32be = (b, at) => ((b[at] << 24) >>> 0) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3];
const u32le = (b, at) => ((b[at + 3] << 24) >>> 0) + (b[at + 2] << 16) + (b[at + 1] << 8) + b[at];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (b, start, end) => {
  let c = 0xffffffff;
  for (let i = start; i < end; i += 1) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const fail = (reason) => ({ ok: false, reason });

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export const logoFormat = (bytes) => {
  const b = view(bytes);
  if (b.length >= 8 && PNG_SIGNATURE.every((value, index) => b[index] === value)) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  if (b.length >= 6 && (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a")) return "gif";
  return "";
};

const pngChunks = (b) => {
  const chunks = [];
  let at = 8;
  while (at + 12 <= b.length) {
    const length = u32be(b, at);
    const end = at + 12 + length;
    if (end > b.length) return null;
    const type = ascii(b, at + 4, 4);
    if (!/^[A-Za-z]{4}$/u.test(type)) return null;
    if (crc32(b, at + 4, at + 8 + length) !== u32be(b, at + 8 + length)) return null;
    chunks.push({ type, start: at, data: at + 8, length, end });
    at = end;
    if (type === "IEND") return { chunks, end: at };
  }
  return null;
};

const PNG_DEPTHS = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
const PNG_CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

const readPng = (b, strict) => {
  const parsed = pngChunks(b);
  if (!parsed) return fail("The PNG file is damaged or incomplete.");
  const { chunks, end } = parsed;
  const [header] = chunks;
  if (header.type !== "IHDR" || header.length !== 13) return fail("The PNG file is damaged or incomplete.");
  if (strict && end !== b.length) return fail("The PNG file has extra data after the image.");
  const width = u32be(b, header.data);
  const height = u32be(b, header.data + 4);
  const depth = b[header.data + 8];
  const color = b[header.data + 9];
  const channels = PNG_CHANNELS[color];
  if (!channels || !PNG_DEPTHS[color].includes(depth) || b[header.data + 10] !== 0 || b[header.data + 11] !== 0 || b[header.data + 12] > 1) {
    return fail("The PNG file is damaged or incomplete.");
  }
  const data = chunks.filter((chunk) => chunk.type === "IDAT");
  if (!data.length || !data.some((chunk) => chunk.length > 0)) return fail("The PNG file is damaged or incomplete.");
  const palette = chunks.find((chunk) => chunk.type === "PLTE");
  if (color === 3 && (!palette || !palette.length || palette.length % 3 || palette.length / 3 > 2 ** depth)) {
    return fail("The PNG file is damaged or incomplete.");
  }
  if (palette && (color === 0 || color === 4)) return fail("The PNG file is damaged or incomplete.");
  const animated = chunks.some((chunk) => ["acTL", "fcTL", "fdAT"].includes(chunk.type));
  return {
    ok: true, format: "png", width, height, animated,
    png: { depth, channels, interlaced: b[header.data + 12] === 1, data: data.map(({ data: start, length }) => [start, length]) },
  };
};

const JPEG_FRAMES = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

const readJpeg = (b, strict) => {
  let at = 2;
  let width = 0;
  let height = 0;
  let scanned = false;
  while (at + 1 < b.length) {
    if (b[at] !== 0xff) return fail("The JPEG file is damaged or incomplete.");
    while (b[at] === 0xff && at < b.length) at += 1;
    const marker = b[at];
    at += 1;
    if (marker === 0xd9) {
      if (!scanned || !width) return fail("The JPEG file is damaged or incomplete.");
      if (strict && b.subarray(at).some((value) => value !== 0 && value !== 0xff)) return fail("The JPEG file has extra data after the image.");
      return { ok: true, format: "jpeg", width, height, animated: false };
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (at + 2 > b.length) break;
    const length = u16be(b, at);
    if (length < 2 || at + length > b.length) break;
    if (JPEG_FRAMES.has(marker)) {
      if (length < 8) break;
      const components = b[at + 7];
      if (components < 1 || components > 4 || length !== 8 + (3 * components)) {
        return fail("The JPEG file is damaged or incomplete.");
      }
      height = u16be(b, at + 3);
      width = u16be(b, at + 5);
    }
    at += length;
    if (marker === 0xda) {
      if (length < 6) return fail("The JPEG file is damaged or incomplete.");
      const scanStart = at;
      scanned = true;
      while (at + 1 < b.length) {
        if (b[at] === 0xff && b[at + 1] !== 0x00 && !(b[at + 1] >= 0xd0 && b[at + 1] <= 0xd7)) break;
        at += 1;
      }
      if (at === scanStart) return fail("The JPEG file is damaged or incomplete.");
    }
  }
  return fail("The JPEG file is damaged or incomplete.");
};

const readWebp = (b, strict) => {
  const size = u32le(b, 4) + 8;
  if (size > b.length || size < 20) return fail("The WebP file is damaged or incomplete.");
  if (strict && size !== b.length) return fail("The WebP file has extra data after the image.");
  let at = 12;
  let canvas = null;
  let frame = null;
  let animated = false;
  while (at + 8 <= size) {
    const type = ascii(b, at, 4);
    const length = u32le(b, at + 4);
    const data = at + 8;
    if (data + length > size) return fail("The WebP file is damaged or incomplete.");
    if (type === "VP8X") {
      if (length < 10) return fail("The WebP file is damaged or incomplete.");
      if (b[data] & 0x02) animated = true;
      canvas = { width: u24le(b, data + 4) + 1, height: u24le(b, data + 7) + 1 };
    } else if (type === "ANIM" || type === "ANMF") {
      animated = true;
    } else if (type === "VP8 " && !frame) {
      if (length < 10 || b[data + 3] !== 0x9d || b[data + 4] !== 0x01 || b[data + 5] !== 0x2a) return fail("The WebP file is damaged or incomplete.");
      frame = { width: u16le(b, data + 6) & 0x3fff, height: u16le(b, data + 8) & 0x3fff };
    } else if (type === "VP8L" && !frame) {
      if (length < 5 || b[data] !== 0x2f) return fail("The WebP file is damaged or incomplete.");
      const bits = u32le(b, data + 1);
      frame = { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    at = data + length + (length & 1);
  }
  if (!frame && !(animated && canvas)) return fail("The WebP file is damaged or incomplete.");
  if (canvas && frame && !animated && (canvas.width !== frame.width || canvas.height !== frame.height)) {
    return fail("The WebP file is damaged or incomplete.");
  }
  const { width, height } = canvas || frame;
  return { ok: true, format: "webp", width, height, animated };
};

const readGif = (b) => {
  if (b.length < 14) return fail("The GIF file is damaged or incomplete.");
  const width = u16le(b, 6);
  const height = u16le(b, 8);
  let at = 13 + (b[10] & 0x80 ? 3 * (2 << (b[10] & 7)) : 0);
  let frames = 0;
  const skipBlocks = () => {
    while (at < b.length && b[at] !== 0) at += b[at] + 1;
    at += 1;
  };
  while (at < b.length) {
    const kind = b[at];
    at += 1;
    if (kind === 0x3b) break;
    if (kind === 0x21) {
      at += 1;
      skipBlocks();
    } else if (kind === 0x2c) {
      if (at + 9 > b.length) return fail("The GIF file is damaged or incomplete.");
      const flags = b[at + 8];
      at += 9 + (flags & 0x80 ? 3 * (2 << (flags & 7)) : 0) + 1;
      skipBlocks();
      frames += 1;
    } else {
      return fail("The GIF file is damaged or incomplete.");
    }
  }
  if (!frames || at > b.length) return fail("The GIF file is damaged or incomplete.");
  return { ok: true, format: "gif", width, height, animated: frames > 1 };
};

const READERS = { png: readPng, jpeg: readJpeg, webp: readWebp, gif: readGif };

// strict applies the rules for a newly chosen logo. Otherwise an existing logo only has to be a readable image.
export const inspectLogoImage = (bytes, { strict = false } = {}) => {
  const b = view(bytes);
  if (!b.length) return fail("The image file is empty.");
  if (strict && b.length > LOGO_LIMITS.bytes) return fail("The image is larger than 1 MiB.");
  const format = logoFormat(b);
  if (!format) return fail("Choose a PNG, JPEG, or still WebP image.");
  if (strict && format === "gif") return fail("GIF images cannot be added as a new logo. Choose a PNG, JPEG, or still WebP image.");
  const info = READERS[format](b, strict);
  if (!info.ok) return info;
  if (!info.width || !info.height) return fail("The image has no width or height.");
  if (strict) {
    if (info.animated) return fail("Animated images cannot be used as a logo. Choose a still image.");
    if (info.width > LOGO_LIMITS.side || info.height > LOGO_LIMITS.side) return fail("The image is wider or taller than 2048 pixels.");
    if (info.width * info.height > LOGO_LIMITS.pixels) return fail("The image has more than 4,000,000 pixels.");
  }
  return { ...info, type: LOGO_TYPES[format], size: b.length };
};

// Keeps only the chunks a PNG needs to draw, so no metadata travels with a normalized logo.
export const cleanPng = (bytes) => {
  const b = view(bytes);
  const parsed = logoFormat(b) === "png" ? pngChunks(b) : null;
  if (!parsed) return null;
  const kept = parsed.chunks.filter((chunk) => ["IHDR", "PLTE", "tRNS", "IDAT", "IEND"].includes(chunk.type));
  const out = new Uint8Array(8 + kept.reduce((sum, chunk) => sum + chunk.end - chunk.start, 0));
  out.set(b.subarray(0, 8));
  let at = 8;
  for (const chunk of kept) {
    out.set(b.subarray(chunk.start, chunk.end), at);
    at += chunk.end - chunk.start;
  }
  return out;
};

export const isCleanPng = (bytes) => {
  const b = view(bytes);
  const cleaned = cleanPng(b);
  return Boolean(cleaned) && cleaned.length === b.length;
};

const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

// The rows of each PNG pass: one pass when not interlaced, up to seven for Adam7.
const pngPasses = ({ width, height, png }) => {
  const bits = png.channels * png.depth;
  const passes = png.interlaced ? ADAM7 : [[0, 0, 1, 1]];
  return passes.map(([x, y, dx, dy]) => {
    const columns = width > x ? Math.ceil((width - x) / dx) : 0;
    const rows = height > y ? Math.ceil((height - y) / dy) : 0;
    return columns && rows ? { rows, stride: Math.ceil((columns * bits) / 8) + 1 } : null;
  }).filter(Boolean);
};

export const pngDecodedLength = (info) => {
  if (!info?.png) return null;
  return pngPasses(info).reduce((sum, { rows, stride }) => sum + rows * stride, 0);
};

export const PNG_DECODE_LIMIT = 256 * 1024 * 1024;

export const pngData = (bytes, info) => {
  const b = view(bytes);
  const total = info.png.data.reduce((sum, [, length]) => sum + length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const [start, length] of info.png.data) {
    out.set(b.subarray(start, start + length), at);
    at += length;
  }
  return out;
};

export const pngScanlinesValid = (pixels, info) => {
  if (!pixels || pixels.length !== pngDecodedLength(info)) return false;
  let at = 0;
  for (const { rows, stride } of pngPasses(info)) {
    for (let row = 0; row < rows; row += 1) {
      if (pixels[at] > 4) return false;
      at += stride;
    }
  }
  return true;
};

const inflateBounded = async (packed, limit) => {
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate"));
  const reader = stream.getReader();
  const out = new Uint8Array(limit);
  let at = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (at + value.length > limit) {
        await reader.cancel().catch(() => {});
        return null;
      }
      out.set(value, at);
      at += value.length;
    }
  } catch {
    return null;
  }
  return at === limit ? out : null;
};

// Checks PNG pixel rows after inflating them. Other formats have no shared check here.
export const checkLogoPixels = async (bytes, info = inspectLogoImage(bytes)) => {
  if (!info.ok) return info;
  if (info.format !== "png") return info;
  const length = pngDecodedLength(info);
  if (length > PNG_DECODE_LIMIT) return fail("The PNG image is too large to check.");
  if (typeof DecompressionStream !== "function") return fail("This browser cannot check PNG image data.");
  const pixels = await inflateBounded(pngData(bytes, info), length);
  return pngScanlinesValid(pixels, info) ? info : fail("The PNG file is damaged or incomplete.");
};

export const inspectIconImage = (bytes, options = {}) => {
  const info = inspectLogoImage(bytes, options);
  if (!info.ok) return info;
  if (info.format !== "png") return fail("The favicon must be a square PNG image.");
  if (info.width !== info.height) return fail("The favicon must be square. Choose a PNG with the same width and height.");
  return info;
};

export const describeLogo = ({ format, width, height, size }) => {
  const name = { png: "PNG", jpeg: "JPEG", webp: "WebP", gif: "GIF" }[format] || "Image";
  const amount = size < 1024 ? `${size} bytes` : `${(size / 1024).toFixed(size < 10240 ? 1 : 0)} KiB`;
  return `${name}, ${width} × ${height} pixels, ${amount}`;
};
