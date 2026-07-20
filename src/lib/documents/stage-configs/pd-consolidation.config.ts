/**
 * PD Consolidation Stage Configuration
 * ─────────────────────────────────────
 * Simple document CRUD with standard validation.
 * Only product_development can upload during consolidation stage.
 */

import type { StageDocumentConfig } from '../stage-document-handler';

export const PD_CONSOLIDATION_CONFIG: StageDocumentConfig = {
  slug: 'pd-consolidation',
  source_type: 'pd_consolidation',
  dept_code: 'PD',
  storage_folder: 'pd-consolidation',
  display_name: 'PD Consolidation',
  category: 'pd_consolidation',
  write_access: ['product_development'],
  allowed_statuses: ['consolidation'],
  allowed_screen_keys: ['consolidation'],
  lock_mode: 'field',
};
