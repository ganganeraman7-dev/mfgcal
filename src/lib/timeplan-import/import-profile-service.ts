/**
 * TPI-2: Import Profile Service
 *
 * CRUD operations for timeplan import mapping profiles.
 * Profiles store reusable column mappings (source column → canonical field)
 * for repeated imports of the same format/layout.
 *
 * Tables:
 *   - timeplan_import_profiles — Profile metadata
 *   - timeplan_import_profile_mappings — Individual field mappings
 *
 * Scoping:
 *   - company: Available to all projects in the company
 *   - project: Available only to a specific project
 *   - customer: Available to all projects for a specific customer
 *
 * Company isolation enforced on all operations.
 */

import type { ServiceResult } from '../project/types';
import type { ImportSourceFormat } from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/** Database row shape for timeplan_import_profiles */
export interface ImportProfileRecord {
  id: string;
  company_id: string;
  profile_name: string;
  description: string | null;
  source_format: ImportSourceFormat;
  is_default: number; // 0 or 1 (SQLite boolean)
  is_active: number;  // 0 or 1
  version: number;
  scope_type: 'company' | 'project' | 'customer';
  scope_id: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

/** Database row shape for timeplan_import_profile_mappings */
export interface ProfileMappingRecord {
  id: string;
  profile_id: string;
  source_column: string;
  target_field: string;
  transformation: string | null; // JSON transformation rule
  is_required: number; // 0 or 1
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** Input for creating a new mapping profile */
export interface CreateProfileInput {
  profile_name: string;
  description?: string;
  source_format: ImportSourceFormat;
  is_default?: boolean;
  scope_type?: 'company' | 'project' | 'customer';
  scope_id?: string;
  mappings: CreateMappingInput[];
}

/** Input for a single field mapping */
export interface CreateMappingInput {
  source_column: string;
  target_field: string;
  transformation?: Record<string, unknown>;
  is_required?: boolean;
  sort_order?: number;
}

/** Input for updating an existing profile */
export interface UpdateProfileInput {
  profile_name?: string;
  description?: string;
  is_default?: boolean;
  is_active?: boolean;
  mappings?: CreateMappingInput[];
}

/** Full profile with mappings */
export interface ImportProfileWithMappings {
  profile: ImportProfileRecord;
  mappings: ProfileMappingRecord[];
}

/** Options for listing profiles */
export interface ListProfilesOptions {
  source_format?: ImportSourceFormat;
  scope_type?: 'company' | 'project' | 'customer';
  scope_id?: string;
  is_active?: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════════
// VALID TARGET FIELDS (canonical field names that mappings can target)
// ═══════════════════════════════════════════════════════════════════════════════

export const VALID_TARGET_FIELDS: readonly string[] = [
  'name',
  'description',
  'category',
  'startDate',
  'finishDate',
  'durationDays',
  'percentComplete',
  'priority',
  'status',
  'constraintType',
  'constraintDate',
  'departmentRaw',
  'ownerRaw',
  'wbs',
  'outlineLevel',
  'externalTaskId',
  'notes',
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// INTERNAL UTILITIES
// ═══════════════════════════════════════════════════════════════════════════════

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SERVICE FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Create a new mapping profile with its field mappings.
 */
export async function createProfile(
  db: D1Database,
  companyId: string,
  userId: string,
  input: CreateProfileInput
): Promise<ServiceResult<ImportProfileWithMappings>> {
  // Validate profile name uniqueness within company
  const existing = await db.prepare(
    `SELECT id FROM timeplan_import_profiles WHERE company_id = ? AND profile_name = ?`
  ).bind(companyId, input.profile_name).first();

  if (existing) {
    return { success: false, error: `Profile name already exists: ${input.profile_name}` };
  }

  // Validate mappings
  if (!input.mappings || input.mappings.length === 0) {
    return { success: false, error: 'At least one mapping is required' };
  }

  // Validate target fields
  for (const mapping of input.mappings) {
    if (!VALID_TARGET_FIELDS.includes(mapping.target_field)) {
      return {
        success: false,
        error: `Invalid target field: ${mapping.target_field}. Valid fields: ${VALID_TARGET_FIELDS.join(', ')}`,
      };
    }
  }

  // Check for duplicate source columns
  const sourceColumns = input.mappings.map(m => m.source_column);
  const uniqueColumns = new Set(sourceColumns);
  if (uniqueColumns.size !== sourceColumns.length) {
    return { success: false, error: 'Duplicate source columns in mapping' };
  }

  const profileId = generateId();
  const now = nowISO();

  // If setting as default, clear existing defaults for this format
  if (input.is_default) {
    await db.prepare(`
      UPDATE timeplan_import_profiles SET is_default = 0, updated_at = ?
      WHERE company_id = ? AND source_format = ? AND is_default = 1
    `).bind(now, companyId, input.source_format).run();
  }

  // Create profile
  await db.prepare(`
    INSERT INTO timeplan_import_profiles (
      id, company_id, profile_name, description, source_format,
      is_default, is_active, version, scope_type, scope_id,
      created_by, updated_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, ?)
  `).bind(
    profileId, companyId, input.profile_name,
    input.description || null, input.source_format,
    input.is_default ? 1 : 0,
    input.scope_type || 'company',
    input.scope_id || null,
    userId, userId, now, now
  ).run();

  // Create mappings
  const mappingRecords: ProfileMappingRecord[] = [];
  for (let i = 0; i < input.mappings.length; i++) {
    const m = input.mappings[i];
    const mappingId = generateId();
    const record: ProfileMappingRecord = {
      id: mappingId,
      profile_id: profileId,
      source_column: m.source_column,
      target_field: m.target_field,
      transformation: m.transformation ? JSON.stringify(m.transformation) : null,
      is_required: m.is_required ? 1 : 0,
      sort_order: m.sort_order ?? i,
      created_at: now,
      updated_at: now,
    };
    mappingRecords.push(record);

    await db.prepare(`
      INSERT INTO timeplan_import_profile_mappings (
        id, profile_id, source_column, target_field, transformation,
        is_required, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      record.id, record.profile_id, record.source_column,
      record.target_field, record.transformation,
      record.is_required, record.sort_order, record.created_at, record.updated_at
    ).run();
  }

  const profile: ImportProfileRecord = {
    id: profileId,
    company_id: companyId,
    profile_name: input.profile_name,
    description: input.description || null,
    source_format: input.source_format,
    is_default: input.is_default ? 1 : 0,
    is_active: 1,
    version: 1,
    scope_type: input.scope_type || 'company',
    scope_id: input.scope_id || null,
    created_by: userId,
    updated_by: userId,
    created_at: now,
    updated_at: now,
  };

  return { success: true, data: { profile, mappings: mappingRecords } };
}

/**
 * Get a profile by ID with its mappings (company-scoped).
 */
export async function getProfile(
  db: D1Database,
  companyId: string,
  profileId: string
): Promise<ServiceResult<ImportProfileWithMappings>> {
  const profile = await db.prepare(
    `SELECT * FROM timeplan_import_profiles WHERE id = ? AND company_id = ?`
  ).bind(profileId, companyId).first<ImportProfileRecord>();

  if (!profile) {
    return { success: false, error: 'Profile not found' };
  }

  const mappingsResult = await db.prepare(
    `SELECT * FROM timeplan_import_profile_mappings WHERE profile_id = ? ORDER BY sort_order ASC`
  ).bind(profileId).all<ProfileMappingRecord>();

  const mappings = mappingsResult.results || [];

  return { success: true, data: { profile, mappings } };
}

/**
 * List profiles for a company (with optional filters).
 */
export async function listProfiles(
  db: D1Database,
  companyId: string,
  options: ListProfilesOptions = {}
): Promise<ServiceResult<ImportProfileRecord[]>> {
  let query = `SELECT * FROM timeplan_import_profiles WHERE company_id = ?`;
  const params: any[] = [companyId];

  if (options.source_format) {
    query += ` AND source_format = ?`;
    params.push(options.source_format);
  }

  if (options.scope_type) {
    query += ` AND scope_type = ?`;
    params.push(options.scope_type);
  }

  if (options.scope_id) {
    query += ` AND scope_id = ?`;
    params.push(options.scope_id);
  }

  if (options.is_active !== undefined) {
    query += ` AND is_active = ?`;
    params.push(options.is_active ? 1 : 0);
  }

  query += ` ORDER BY is_default DESC, profile_name ASC`;

  const result = await db.prepare(query).bind(...params).all<ImportProfileRecord>();
  return { success: true, data: result.results || [] };
}

/**
 * Update a profile's metadata and optionally replace its mappings.
 */
export async function updateProfile(
  db: D1Database,
  companyId: string,
  userId: string,
  profileId: string,
  input: UpdateProfileInput
): Promise<ServiceResult<ImportProfileWithMappings>> {
  const existing = await db.prepare(
    `SELECT * FROM timeplan_import_profiles WHERE id = ? AND company_id = ?`
  ).bind(profileId, companyId).first<ImportProfileRecord>();

  if (!existing) {
    return { success: false, error: 'Profile not found' };
  }

  const now = nowISO();

  // If renaming, check uniqueness
  if (input.profile_name && input.profile_name !== existing.profile_name) {
    const nameConflict = await db.prepare(
      `SELECT id FROM timeplan_import_profiles WHERE company_id = ? AND profile_name = ? AND id != ?`
    ).bind(companyId, input.profile_name, profileId).first();

    if (nameConflict) {
      return { success: false, error: `Profile name already exists: ${input.profile_name}` };
    }
  }

  // If setting as default, clear existing defaults
  if (input.is_default) {
    await db.prepare(`
      UPDATE timeplan_import_profiles SET is_default = 0, updated_at = ?
      WHERE company_id = ? AND source_format = ? AND is_default = 1 AND id != ?
    `).bind(now, companyId, existing.source_format, profileId).run();
  }

  // Update profile metadata
  await db.prepare(`
    UPDATE timeplan_import_profiles
    SET profile_name = ?, description = ?, is_default = ?, is_active = ?,
        version = version + 1, updated_by = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(
    input.profile_name ?? existing.profile_name,
    input.description !== undefined ? input.description : existing.description,
    input.is_default !== undefined ? (input.is_default ? 1 : 0) : existing.is_default,
    input.is_active !== undefined ? (input.is_active ? 1 : 0) : existing.is_active,
    userId, now, profileId, companyId
  ).run();

  // If mappings provided, replace all existing mappings
  if (input.mappings) {
    // Validate mappings
    if (input.mappings.length === 0) {
      return { success: false, error: 'At least one mapping is required' };
    }

    for (const mapping of input.mappings) {
      if (!VALID_TARGET_FIELDS.includes(mapping.target_field)) {
        return {
          success: false,
          error: `Invalid target field: ${mapping.target_field}`,
        };
      }
    }

    // Check for duplicate source columns
    const sourceColumns = input.mappings.map(m => m.source_column);
    const uniqueColumns = new Set(sourceColumns);
    if (uniqueColumns.size !== sourceColumns.length) {
      return { success: false, error: 'Duplicate source columns in mapping' };
    }

    // Delete existing mappings
    await db.prepare(
      `DELETE FROM timeplan_import_profile_mappings WHERE profile_id = ?`
    ).bind(profileId).run();

    // Insert new mappings
    for (let i = 0; i < input.mappings.length; i++) {
      const m = input.mappings[i];
      await db.prepare(`
        INSERT INTO timeplan_import_profile_mappings (
          id, profile_id, source_column, target_field, transformation,
          is_required, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        generateId(), profileId, m.source_column, m.target_field,
        m.transformation ? JSON.stringify(m.transformation) : null,
        m.is_required ? 1 : 0, m.sort_order ?? i, now, now
      ).run();
    }
  }

  // Return updated profile with mappings
  return getProfile(db, companyId, profileId);
}

/**
 * Delete a profile and its mappings (CASCADE via FK).
 */
export async function deleteProfile(
  db: D1Database,
  companyId: string,
  profileId: string
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT id FROM timeplan_import_profiles WHERE id = ? AND company_id = ?`
  ).bind(profileId, companyId).first();

  if (!existing) {
    return { success: false, error: 'Profile not found' };
  }

  // Mappings are deleted via CASCADE (FK constraint)
  await db.prepare(
    `DELETE FROM timeplan_import_profiles WHERE id = ? AND company_id = ?`
  ).bind(profileId, companyId).run();

  return { success: true };
}

/**
 * Get the default profile for a given format (if any).
 */
export async function getDefaultProfile(
  db: D1Database,
  companyId: string,
  sourceFormat: ImportSourceFormat
): Promise<ServiceResult<ImportProfileWithMappings | null>> {
  const profile = await db.prepare(
    `SELECT * FROM timeplan_import_profiles WHERE company_id = ? AND source_format = ? AND is_default = 1 AND is_active = 1`
  ).bind(companyId, sourceFormat).first<ImportProfileRecord>();

  if (!profile) {
    return { success: true, data: null };
  }

  const mappingsResult = await db.prepare(
    `SELECT * FROM timeplan_import_profile_mappings WHERE profile_id = ? ORDER BY sort_order ASC`
  ).bind(profile.id).all<ProfileMappingRecord>();

  return { success: true, data: { profile, mappings: mappingsResult.results || [] } };
}

/**
 * Duplicate an existing profile with a new name.
 */
export async function duplicateProfile(
  db: D1Database,
  companyId: string,
  userId: string,
  sourceProfileId: string,
  newName: string
): Promise<ServiceResult<ImportProfileWithMappings>> {
  // Get source profile
  const sourceResult = await getProfile(db, companyId, sourceProfileId);
  if (!sourceResult.success || !sourceResult.data) {
    return { success: false, error: 'Source profile not found' };
  }

  const { profile: source, mappings: sourceMappings } = sourceResult.data;

  // Create new profile with same mappings
  return createProfile(db, companyId, userId, {
    profile_name: newName,
    description: source.description || undefined,
    source_format: source.source_format,
    is_default: false, // Never copy default status
    scope_type: source.scope_type,
    scope_id: source.scope_id || undefined,
    mappings: sourceMappings.map(m => ({
      source_column: m.source_column,
      target_field: m.target_field,
      transformation: m.transformation ? JSON.parse(m.transformation) : undefined,
      is_required: m.is_required === 1,
      sort_order: m.sort_order,
    })),
  });
}
