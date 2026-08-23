/**
 * TPI-8A: MS Project MPP Adapter Registration
 *
 * Registers the MS Project MPP binary adapter with the global AdapterRegistry.
 * Import this module to make the adapter available for use.
 *
 * Registration is side-effect-based: importing this module registers
 * the adapter. This follows the same pattern as register-excel-adapter.ts
 * and register-ms-project-xml-adapter.ts.
 *
 * Usage:
 *   import './adapters/register-ms-project-mpp-adapter';
 *   // MPP adapter is now available via adapterRegistry.getAdapter('microsoft_project_mpp')
 */

import { adapterRegistry } from './adapter-registry';
import { msProjectMppAdapter } from './ms-project-mpp-adapter';

// Register the MS Project MPP adapter for the 'microsoft_project_mpp' source format.
// This handles .mpp files (Microsoft Project 2000-2019 binary format).
adapterRegistry.register(msProjectMppAdapter);

export { msProjectMppAdapter };
