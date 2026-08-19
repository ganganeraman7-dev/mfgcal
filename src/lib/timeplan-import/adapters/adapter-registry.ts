/**
 * TPI-2: Adapter Registry
 *
 * Defines the concrete adapter interface and provides a registry
 * that resolves ImportSourceFormat → adapter instance.
 *
 * TPI-2 establishes the infrastructure. Actual adapter implementations
 * (Excel, MPP, Project XML) are registered in later TPI phases.
 *
 * Adapter Contract:
 *   - Adapters convert source files into CanonicalTimeplan
 *   - Adapters must NOT access database or external services
 *   - Adapters perform pure data transformation only
 *   - Adapters must generate deterministic external IDs
 *   - Adapters must normalize dates to ISO 8601 (YYYY-MM-DD)
 *   - Adapters must normalize durations to working days
 *   - Adapters must normalize priorities to low/medium/high/critical
 *   - Adapters must normalize statuses to MfgCal values
 */

import type { ServiceResult } from '../../project/types';
import type {
  ImportSourceFormat,
  CanonicalTimeplan,
} from '../types';

// ═══════════════════════════════════════════════════════════════════════════════
// ADAPTER INTERFACE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Input provided to an adapter's parse method.
 */
export interface AdapterParseInput {
  /** Raw file content */
  fileBuffer: ArrayBuffer;

  /** Original file name (used for metadata, error messages) */
  fileName: string;

  /** Import ID (for provenance — included in canonical model) */
  importId: string;

  /**
   * Column mapping (Excel only, null for MPP/XML).
   * Maps source column headers → canonical field names.
   */
  columnMapping?: ColumnMapping;
}

/**
 * Column mapping configuration (primarily for Excel adapter).
 * Structured formats (MPP/XML) use fixed schema and don't need this.
 */
export interface ColumnMapping {
  /** Maps source column name → canonical field name */
  fieldMappings: Record<string, string>;

  /** Header row index (0-based) */
  headerRow: number;

  /** First data row index (0-based, typically headerRow + 1) */
  dataStartRow: number;

  /** Optional: column to use for external task ID generation */
  idColumn?: string;
}

/**
 * Detected columns from a source file (Excel only).
 * Used by the mapping UI to present available columns.
 */
export interface DetectedColumns {
  /** Header row index (0-based) */
  headerRow: number;

  /** Detected column names in order */
  columns: string[];

  /** Sample data rows (first 5) for preview */
  sampleRows: Record<string, string>[];

  /** Total data rows detected (excluding header) */
  totalRows: number;
}

/**
 * The contract that all format adapters must implement.
 *
 * Each adapter converts its source format into a CanonicalTimeplan.
 * Adapters must:
 *   - Be stateless (no stored references to DB or services)
 *   - Produce deterministic output for the same input
 *   - Not throw on missing optional data
 *   - Return ServiceResult with meaningful errors on failure
 */
export interface TimeplanImportAdapter {
  /** Supported file extensions (e.g., ['.xlsx', '.xls']) */
  readonly supportedExtensions: readonly string[];

  /** Human-readable format name for UI display */
  readonly formatName: string;

  /** Source format identifier */
  readonly sourceFormat: ImportSourceFormat;

  /**
   * Parse the source file into a CanonicalTimeplan.
   *
   * Must NOT access database or external services.
   * Pure data transformation only.
   *
   * @param input - File buffer, name, and optional column mapping
   * @returns CanonicalTimeplan on success, error details on failure
   */
  parse(input: AdapterParseInput): Promise<ServiceResult<CanonicalTimeplan>>;

  /**
   * Quick validation that the file can be parsed by this adapter.
   * Used during format detection to confirm the adapter can handle the file.
   *
   * Should be fast (inspect headers/magic bytes, not full parse).
   *
   * @param fileBuffer - Raw file content
   * @param fileName - Original file name
   * @returns true if this adapter can handle the file
   */
  canParse(fileBuffer: ArrayBuffer, fileName: string): Promise<boolean>;

  /**
   * Detect column headers from the source file.
   * Returns available columns for the mapping UI.
   *
   * Only applicable to Excel adapter (returns null for MPP/XML).
   *
   * @param fileBuffer - Raw file content
   * @returns Detected columns or null if not applicable
   */
  detectColumns?(fileBuffer: ArrayBuffer): Promise<ServiceResult<DetectedColumns | null>>;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADAPTER REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Registry that manages format → adapter mappings.
 *
 * Adapters register themselves during application startup.
 * The registry resolves a format to its corresponding adapter instance.
 */
class AdapterRegistry {
  private adapters = new Map<ImportSourceFormat, TimeplanImportAdapter>();

  /**
   * Register an adapter for a source format.
   * Throws if an adapter is already registered for the format.
   */
  register(adapter: TimeplanImportAdapter): void {
    if (this.adapters.has(adapter.sourceFormat)) {
      throw new Error(
        `Adapter already registered for format: ${adapter.sourceFormat} (${this.adapters.get(adapter.sourceFormat)!.formatName})`
      );
    }
    this.adapters.set(adapter.sourceFormat, adapter);
  }

  /**
   * Get the adapter for a given format.
   * Returns null if no adapter is registered.
   */
  getAdapter(format: ImportSourceFormat): TimeplanImportAdapter | null {
    return this.adapters.get(format) || null;
  }

  /**
   * Check if an adapter is registered for the given format.
   */
  hasAdapter(format: ImportSourceFormat): boolean {
    return this.adapters.has(format);
  }

  /**
   * Get all registered format names (for error messages, diagnostics).
   */
  getRegisteredFormats(): ImportSourceFormat[] {
    return Array.from(this.adapters.keys());
  }

  /**
   * Get all registered adapters.
   */
  getAllAdapters(): TimeplanImportAdapter[] {
    return Array.from(this.adapters.values());
  }

  /**
   * Clear all registrations (for testing only).
   */
  clear(): void {
    this.adapters.clear();
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// SINGLETON INSTANCE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Global adapter registry instance.
 * Format adapters register themselves here during module initialization.
 *
 * Usage:
 *   // In adapter module (TPI-3+):
 *   import { adapterRegistry } from './adapters/adapter-registry';
 *   adapterRegistry.register(new ExcelAdapter());
 *
 *   // In import orchestration:
 *   const adapter = adapterRegistry.getAdapter('excel');
 *   if (!adapter) throw new Error('No adapter for excel');
 *   const result = await adapter.parse({ fileBuffer, fileName, importId });
 */
export const adapterRegistry = new AdapterRegistry();

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER — Resolve adapter with error handling
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Resolve an adapter for the given format, returning a ServiceResult.
 *
 * Provides a cleaner API for service consumers that use ServiceResult pattern.
 */
export function resolveAdapter(format: ImportSourceFormat): ServiceResult<TimeplanImportAdapter> {
  const adapter = adapterRegistry.getAdapter(format);

  if (!adapter) {
    const registered = adapterRegistry.getRegisteredFormats();
    return {
      success: false,
      error: `No adapter registered for format: ${format}. Registered formats: [${registered.join(', ')}]`,
    };
  }

  return { success: true, data: adapter };
}
