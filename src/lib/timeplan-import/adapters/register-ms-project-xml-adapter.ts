/**
 * TPI-4: MS Project XML Adapter Registration
 *
 * Registers the MS Project XML adapter with the global AdapterRegistry.
 * Import this module to make the adapter available for use.
 *
 * Registration is side-effect-based: importing this module registers
 * the adapter. This follows the same pattern as register-excel-adapter.ts.
 *
 * Usage:
 *   import './adapters/register-ms-project-xml-adapter';
 *   // MS Project XML adapter is now available via adapterRegistry.getAdapter('microsoft_project_xml')
 */

import { adapterRegistry } from './adapter-registry';
import { msProjectXmlAdapter } from './ms-project-xml-adapter';

// Register the MS Project XML adapter for the 'microsoft_project_xml' source format.
// This handles .xml files that contain MS Project XML structure.
adapterRegistry.register(msProjectXmlAdapter);

export { msProjectXmlAdapter };
