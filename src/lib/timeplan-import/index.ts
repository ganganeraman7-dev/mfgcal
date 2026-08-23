/**
 * TPI — Universal Timeplan Import Module
 *
 * Entry point for all timeplan import types and utilities.
 *
 * TPI-1: Canonical Timeplan Model (types.ts)
 * TPI-2: Import Job Framework (services below)
 * TPI-3: Excel Adapter (excel-adapter.ts, register-excel-adapter.ts)
 * TPI-5: Transformation + Validation + Preview
 */

export * from './types';
export * from './import-job-service';
export * from './format-detection-service';
export * from './import-profile-service';
export * from './import-transformation-engine';
export * from './import-validation-engine';
export * from './import-preview-engine';
export * from './import-execution-service';
export * from './adapters/adapter-registry';

// TPI-7: Reconciliation
export * from './reconciliation-types';
export * from './reconciliation-engine';
export * from './reconciliation-apply-service';
export * from './reconciliation-service';

// TPI-3: Excel adapter — importing this module registers the adapter
export * from './adapters/excel-adapter';
import './adapters/register-excel-adapter';

// TPI-4: MS Project XML adapter — importing this module registers the adapter
export * from './adapters/ms-project-xml-adapter';
import './adapters/register-ms-project-xml-adapter';

// TPI-8A: MS Project MPP binary adapter — importing this module registers the adapter
export * from './adapters/ms-project-mpp-adapter';
import './adapters/register-ms-project-mpp-adapter';
