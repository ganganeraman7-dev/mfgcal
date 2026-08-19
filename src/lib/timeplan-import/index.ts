/**
 * TPI — Universal Timeplan Import Module
 *
 * Entry point for all timeplan import types and utilities.
 *
 * TPI-1: Canonical Timeplan Model (types.ts)
 * TPI-2: Import Job Framework (services below)
 * TPI-3: Excel Adapter (excel-adapter.ts, register-excel-adapter.ts)
 */

export * from './types';
export * from './import-job-service';
export * from './format-detection-service';
export * from './import-profile-service';
export * from './import-validation-engine';
export * from './import-preview-engine';
export * from './import-execution-service';
export * from './adapters/adapter-registry';

// TPI-3: Excel adapter — importing this module registers the adapter
export * from './adapters/excel-adapter';
import './adapters/register-excel-adapter';

// TPI-4: MS Project XML adapter — importing this module registers the adapter
export * from './adapters/ms-project-xml-adapter';
import './adapters/register-ms-project-xml-adapter';
