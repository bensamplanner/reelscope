/**
 * ReelScope Client-Side Binary Image Validator
 * Verifies magic bytes, declared MIME types, file extensions, and size limits
 * to prevent SVG/markup uploads and MIME spoofing prior to Supabase Storage upload.
 */

export const MEDIA_ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

export const BRAND_LOGO_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const BRAND_FAVICON_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/x-icon',
]);

export const MAX_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_BRAND_LOGO_BYTES = 2 * 1024 * 1024;
export const MAX_BRAND_FAVICON_BYTES = 1 * 1024 * 1024;

const BLOCKED_EXTENSIONS = new Set([
  'svg',
  'svgz',
  'xml',
  'html',
  'htm',
  'xhtml',
  'js',
  'mjs',
]);

function normalizeMime(mime) {
  const clean = String(mime || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  if (clean === 'image/vnd.microsoft.icon') return 'image/x-icon';
  return clean;
}

function readAscii(bytes, start, length) {
  let out = '';
  const end = Math.min(bytes.length, start + length);
  for (let i = start; i < end; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

export function looksLikeSvgOrMarkup(bytes) {
  if (!bytes || bytes.length === 0) return false;
  let offset = 0;
  // Skip UTF-8 BOM if present
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    offset = 3;
  }
  const head = readAscii(bytes, offset, 256).trimStart().toLowerCase();
  return (
    head.startsWith('<svg') ||
    head.startsWith('<?xml') ||
    head.startsWith('<!doctype') ||
    head.startsWith('<html') ||
    head.startsWith('<script') ||
    head.includes('<svg') ||
    head.includes('<script')
  );
}

export function detectImageSignature(bytes) {
  if (!bytes || bytes.length < 3) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png', allowedExts: ['png'] };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg', allowedExts: ['jpg', 'jpeg'] };
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 4) === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp', allowedExts: ['webp'] };
  }

  // AVIF: ISO BMFF ftyp box with avif / avis brand
  if (bytes.length >= 12 && readAscii(bytes, 4, 4) === 'ftyp') {
    const brands = readAscii(bytes, 8, 28);
    if (brands.includes('avif') || brands.includes('avis')) {
      return { mime: 'image/avif', ext: 'avif', allowedExts: ['avif'] };
    }
  }

  // ICO: 00 00 01 00 with image count >= 1
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    bytes[2] === 0x01 &&
    bytes[3] === 0x00 &&
    (bytes[4] | (bytes[5] << 8)) >= 1
  ) {
    return { mime: 'image/x-icon', ext: 'ico', allowedExts: ['ico'] };
  }

  return null;
}

function formatAllowedList(allowedMimes) {
  const names = [];
  if (allowedMimes.has('image/png')) names.push('PNG');
  if (allowedMimes.has('image/jpeg')) names.push('JPEG');
  if (allowedMimes.has('image/webp')) names.push('WebP');
  if (allowedMimes.has('image/avif')) names.push('AVIF');
  if (allowedMimes.has('image/x-icon')) names.push('ICO');
  if (names.length <= 1) return names[0] || 'image';
  return `${names.slice(0, -1).join(', ')}, or ${names[names.length - 1]}`;
}

/**
 * Validates a File/Blob against allowed MIME types, size limits, and binary magic bytes.
 * Returns { mime, ext, safeFileName } or throws a user-friendly Error.
 */
export async function validateImageFile(
  file,
  { allowedMimes, maxBytes, label = 'Image' }
) {
  if (!file || typeof file.slice !== 'function') {
    throw new Error(`Choose a valid ${label.toLowerCase()} file to upload.`);
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new Error(`${label} file is empty.`);
  }
  if (file.size > maxBytes) {
    const mb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new Error(`${label} file exceeds the ${mb} MB limit.`);
  }

  const rawName = String(file.name || '').trim();
  const lastDot = rawName.lastIndexOf('.');
  const rawExt = lastDot > 0 ? rawName.slice(lastDot + 1).toLowerCase() : '';
  const declaredMime = normalizeMime(file.type);

  if (
    BLOCKED_EXTENSIONS.has(rawExt) ||
    declaredMime.includes('svg') ||
    declaredMime.includes('xml') ||
    declaredMime.includes('html')
  ) {
    throw new Error(`SVG and markup files are not permitted. Use ${formatAllowedList(allowedMimes)}.`);
  }

  const headerBuf = await file.slice(0, 256).arrayBuffer();
  const headerBytes = new Uint8Array(headerBuf);

  if (looksLikeSvgOrMarkup(headerBytes)) {
    throw new Error(`SVG or markup content detected. Upload a valid ${formatAllowedList(allowedMimes)} file.`);
  }

  const detected = detectImageSignature(headerBytes);
  if (!detected) {
    throw new Error(`Unrecognized or corrupted image file. Only ${formatAllowedList(allowedMimes)} files are supported.`);
  }

  if (!allowedMimes.has(detected.mime)) {
    throw new Error(`${label} must be ${formatAllowedList(allowedMimes)}.`);
  }

  if (declaredMime && declaredMime !== detected.mime) {
    throw new Error(
      `File type mismatch: file contents do not match declared MIME type (${declaredMime}).`
    );
  }

  if (rawExt && !detected.allowedExts.includes(rawExt)) {
    throw new Error(
      `File extension ".${rawExt}" does not match actual ${detected.ext.toUpperCase()} image contents.`
    );
  }

  const rawStem = lastDot > 0 ? rawName.slice(0, lastDot) : rawName;
  const safeStem =
    rawStem
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'asset';

  return {
    mime: detected.mime,
    ext: detected.ext,
    safeFileName: `${safeStem}.${detected.ext}`,
  };
}
