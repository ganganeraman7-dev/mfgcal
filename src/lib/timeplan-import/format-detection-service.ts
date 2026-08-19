/**
 * TPI-2: Format Detection Service
 *
 * Detects the import source format from:
 *   1. File extension (primary)
 *   2. Content sniffing (secondary, for XML disambiguation)
 *
 * Supported formats (V1):
 *   - Excel: .xlsx, .xls
 *   - Microsoft Project: .mpp
 *   - Microsoft Project XML: .xml (verified by root element inspection)
 *
 * This service does NOT parse the file — it only identifies the format.
 * The actual parsing is delegated to format-specific adapters (TPI-3+).
 */

import type { ServiceResult } from '../project/types';
import type { ImportSourceFormat } from './types';
import { ALLOWED_EXTENSIONS, ALL_ALLOWED_EXTENSIONS, IMPORT_FILE_LIMITS } from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/** Result of format detection */
export interface FormatDetectionResult {
  /** Detected source format */
  format: ImportSourceFormat;
  /** File extension (lowercase, with dot) */
  extension: string;
  /** Whether content sniffing was performed */
  contentVerified: boolean;
  /** Confidence level */
  confidence: 'high' | 'medium';
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

/** MS Project XML namespace that must appear in the root element */
const MS_PROJECT_XML_NAMESPACE = 'http://schemas.microsoft.com/project';

/** MS Project XML root element tag */
const MS_PROJECT_XML_ROOT_TAG = '<Project';

/** ZIP magic bytes (Excel .xlsx is a ZIP archive) */
const ZIP_MAGIC = new Uint8Array([0x50, 0x4B, 0x03, 0x04]);

/** OLE2 Compound Document magic bytes (.xls, .mpp) */
const OLE2_MAGIC = new Uint8Array([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]);

/** XML BOM or declaration prefix patterns */
const XML_PREFIXES = ['<?xml', '<Project', '\uFEFF<?xml'];

// ═══════════════════════════════════════════════════════════════════════════════
// SERVICE FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Detect the import source format from file name and optional content.
 *
 * @param fileName - Original file name (used for extension detection)
 * @param fileBuffer - Optional file content (used for XML disambiguation)
 * @returns ServiceResult with the detected format or an error
 */
export async function detectFormat(
  fileName: string,
  fileBuffer?: ArrayBuffer
): Promise<ServiceResult<FormatDetectionResult>> {
  // Extract extension
  const extension = extractExtension(fileName);

  if (!extension) {
    return { success: false, error: 'File has no extension' };
  }

  // Check if extension is allowed
  if (!ALL_ALLOWED_EXTENSIONS.includes(extension)) {
    return {
      success: false,
      error: `Unsupported file extension: ${extension}. Allowed: ${ALL_ALLOWED_EXTENSIONS.join(', ')}`,
    };
  }

  // Detect format based on extension
  const format = getFormatFromExtension(extension);

  if (!format) {
    return { success: false, error: `Cannot determine format for extension: ${extension}` };
  }

  // For .xml files, verify content is MS Project XML (not generic XML)
  if (extension === '.xml') {
    if (!fileBuffer) {
      // No content to verify — return with medium confidence
      return {
        success: true,
        data: {
          format: 'microsoft_project_xml',
          extension,
          contentVerified: false,
          confidence: 'medium',
        },
      };
    }

    const isProjectXml = await verifyMsProjectXml(fileBuffer);
    if (!isProjectXml) {
      return {
        success: false,
        error: 'XML file is not a valid Microsoft Project XML file. Expected root element <Project> with Microsoft Project namespace.',
      };
    }

    return {
      success: true,
      data: {
        format: 'microsoft_project_xml',
        extension,
        contentVerified: true,
        confidence: 'high',
      },
    };
  }

  // For other extensions, content verification is optional but adds confidence
  let contentVerified = false;
  if (fileBuffer) {
    contentVerified = verifyMagicBytes(extension, fileBuffer);
  }

  return {
    success: true,
    data: {
      format,
      extension,
      contentVerified,
      confidence: contentVerified ? 'high' : 'medium',
    },
  };
}

/**
 * Validate file size against configured limits.
 */
export function validateFileSize(fileSize: number): ServiceResult<void> {
  if (fileSize <= 0) {
    return { success: false, error: 'File is empty' };
  }

  if (fileSize > IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES) {
    const maxMB = IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES / (1024 * 1024);
    return { success: false, error: `File size exceeds maximum of ${maxMB} MB` };
  }

  return { success: true };
}

/**
 * Validate file extension is allowed.
 */
export function validateExtension(fileName: string): ServiceResult<{ extension: string }> {
  const extension = extractExtension(fileName);

  if (!extension) {
    return { success: false, error: 'File has no extension' };
  }

  if (!ALL_ALLOWED_EXTENSIONS.includes(extension)) {
    return {
      success: false,
      error: `Unsupported file extension: ${extension}. Allowed: ${ALL_ALLOWED_EXTENSIONS.join(', ')}`,
    };
  }

  return { success: true, data: { extension } };
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTERNAL HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract the file extension (lowercase, with leading dot).
 */
function extractExtension(fileName: string): string | null {
  const lastDot = fileName.lastIndexOf('.');
  if (lastDot === -1 || lastDot === fileName.length - 1) {
    return null;
  }
  return fileName.slice(lastDot).toLowerCase();
}

/**
 * Map a file extension to its ImportSourceFormat.
 */
function getFormatFromExtension(extension: string): ImportSourceFormat | null {
  for (const [format, extensions] of Object.entries(ALLOWED_EXTENSIONS)) {
    if ((extensions as readonly string[]).includes(extension)) {
      return format as ImportSourceFormat;
    }
  }
  return null;
}

/**
 * Verify that an XML file is Microsoft Project XML by checking
 * the root element and namespace declaration.
 *
 * Reads the first ~4KB of the file to find the root element.
 * Does NOT fully parse the XML.
 */
async function verifyMsProjectXml(fileBuffer: ArrayBuffer): Promise<boolean> {
  // Read the first 4096 bytes (enough to find root element and namespace)
  const slice = fileBuffer.slice(0, 4096);
  const text = new TextDecoder('utf-8', { fatal: false }).decode(slice);

  // Strip BOM if present
  const content = text.replace(/^\uFEFF/, '');

  // Must contain <Project and the MS Project namespace
  const hasRootTag = content.includes(MS_PROJECT_XML_ROOT_TAG);
  const hasNamespace = content.includes(MS_PROJECT_XML_NAMESPACE);

  return hasRootTag && hasNamespace;
}

/**
 * Verify file magic bytes match expected format.
 * Used for confidence boosting (not required for detection).
 */
function verifyMagicBytes(extension: string, fileBuffer: ArrayBuffer): boolean {
  if (fileBuffer.byteLength < 8) return false;

  const header = new Uint8Array(fileBuffer.slice(0, 8));

  switch (extension) {
    case '.xlsx':
      // XLSX is a ZIP file
      return matchesMagic(header, ZIP_MAGIC);

    case '.xls':
      // XLS is OLE2 Compound Document
      return matchesMagic(header, OLE2_MAGIC);

    case '.mpp':
      // MPP is OLE2 Compound Document
      return matchesMagic(header, OLE2_MAGIC);

    default:
      return false;
  }
}

/**
 * Check if file header starts with expected magic bytes.
 */
function matchesMagic(header: Uint8Array, magic: Uint8Array): boolean {
  if (header.length < magic.length) return false;
  for (let i = 0; i < magic.length; i++) {
    if (header[i] !== magic[i]) return false;
  }
  return true;
}
