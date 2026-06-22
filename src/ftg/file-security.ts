// FTG File Security — Type validation, size limits, secure storage

const MAX_FILE_SIZE_MB = 25;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const ALLOWED_EXTENSIONS = new Set([
  // Documents
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv',
  // Images
  'jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp',
  // CAD/Engineering
  'dwg', 'dxf', 'step', 'stp', 'iges', 'igs', 'stl', '3mf',
  // Archives
  'zip', 'rar', '7z',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain', 'text/csv',
  'image/jpeg', 'image/png', 'image/gif', 'image/bmp', 'image/svg+xml', 'image/webp',
  'application/zip', 'application/x-rar-compressed', 'application/x-7z-compressed',
  'application/octet-stream', // CAD files often use this
]);

// Magic bytes for common file types
const MAGIC_BYTES: [string, number[]][] = [
  ['pdf', [0x25, 0x50, 0x44, 0x46]],
  ['zip', [0x50, 0x4B, 0x03, 0x04]],
  ['png', [0x89, 0x50, 0x4E, 0x47]],
  ['jpg', [0xFF, 0xD8, 0xFF]],
  ['gif', [0x47, 0x49, 0x46]],
  ['rar', [0x52, 0x61, 0x72, 0x21]],
];

export interface FileValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateFile(fileName: string, fileSize: number, mimeType: string): FileValidationResult {
  const errors: string[] = [];

  // Size check
  if (fileSize > MAX_FILE_SIZE_BYTES) {
    errors.push(`File exceeds ${MAX_FILE_SIZE_MB}MB limit`);
  }
  if (fileSize === 0) {
    errors.push('File is empty');
  }

  // Extension check
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    errors.push(`File type .${ext} is not allowed`);
  }

  // MIME type check
  if (!ALLOWED_MIME_TYPES.has(mimeType) && mimeType !== 'application/octet-stream') {
    errors.push(`MIME type ${mimeType} is not allowed`);
  }

  // Filename sanitization check
  if (/[<>:"/\\|?*\x00-\x1f]/.test(fileName)) {
    errors.push('Filename contains invalid characters');
  }
  if (fileName.startsWith('.')) {
    errors.push('Hidden files are not allowed');
  }

  return { valid: errors.length === 0, errors };
}

export function validateFileBytes(buffer: ArrayBuffer, expectedExt: string): boolean {
  const bytes = new Uint8Array(buffer).slice(0, 8);
  for (const [ext, magic] of MAGIC_BYTES) {
    if (ext === expectedExt) {
      return magic.every((b, i) => bytes[i] === b);
    }
  }
  // If no magic bytes rule, allow (CAD files etc.)
  return true;
}

export function sanitizeFileName(name: string): string {
  return name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\.{2,}/g, '.')
    .slice(0, 255);
}

export function generateStorageKey(companyId: string, fileName: string): string {
  const timestamp = Date.now();
  const random = crypto.randomUUID().slice(0, 8);
  const safe = sanitizeFileName(fileName);
  return `ftg/${companyId}/${timestamp}-${random}/${safe}`;
}
