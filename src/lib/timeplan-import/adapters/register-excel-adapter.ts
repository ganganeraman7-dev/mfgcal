/**
 * TPI-3: Excel Adapter Registration
 *
 * Registers the Excel adapter with the global AdapterRegistry.
 * Import this module to make the Excel adapter available for use.
 *
 * Registration is side-effect-based: importing this module registers
 * the adapter. This follows the pattern described in adapter-registry.ts.
 *
 * Usage:
 *   import './adapters/register-excel-adapter';
 *   // Excel adapter is now available via adapterRegistry.getAdapter('excel')
 */

import { adapterRegistry } from './adapter-registry';
import { excelAdapter } from './excel-adapter';

// Register the Excel adapter for the 'excel' source format.
// This handles both .xlsx and .xls files.
adapterRegistry.register(excelAdapter);

export { excelAdapter };
