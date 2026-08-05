-- Performance Phase 2 (P2-05): Add indexes for high-frequency query patterns.
--
-- These indexes target query patterns observed on the RFQ Detail page (every page load),
-- the DeptReviewerDashboard (4 queries per load), analytics service, and document handlers.
--
-- Criteria: only indexes NOT already present in migration files (some existed only in
-- schema.sql for fresh installs but never as migrations for existing databases).
--
-- Safe: additive only, uses IF NOT EXISTS, no schema or data changes.

-- 1. activity(entity_type, entity_id)
--    Hot path: RFQ Detail page loads activity timeline on EVERY view.
--    Query: WHERE entity_type = 'rfq' AND entity_id = ?
--    Exists in schema.sql but never migrated to existing databases.
CREATE INDEX IF NOT EXISTS idx_activity_entity ON activity(entity_type, entity_id);

-- 2. notes(rfq_id, user_id)
--    Hot path: RFQ Detail page loads user-specific notes per page view.
--    Query: WHERE rfq_id = ? AND user_id = ?
--    Only idx_notes_rfq(rfq_id) existed; composite covers the exact filter pattern.
CREATE INDEX IF NOT EXISTS idx_notes_rfq_user ON notes(rfq_id, user_id);

-- 3. rfq_department_tasks(assigned_to, status)
--    Hot path: DeptReviewerDashboard fires 4 COUNT queries per page load filtering
--    on (assigned_to = ? AND status = ?). Also used by documents handler and timeline API.
--    Only idx_rfq_dept_tasks_assignee(assigned_to) existed; composite avoids table lookup
--    for status filtering.
CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_assigned_status ON rfq_department_tasks(assigned_to, status);

-- 4. rfq_department_tasks(company_id, status)
--    Analytics: getPipelineBreakdown, getUserPerformance, getWorkload all filter
--    WHERE company_id = ? AND status NOT IN (...).
--    Existing idx_rfq_dept_tasks_dept(company_id, department_id) doesn't cover status.
CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_company_status ON rfq_department_tasks(company_id, status);

-- 5. rfq_activity_logs(rfq_id)
--    Hot path: RFQ Detail fallback timeline (fires when activity table is empty).
--    Query: WHERE al.rfq_id = ? ORDER BY performed_at DESC
--    Exists in schema.sql but never migrated.
CREATE INDEX IF NOT EXISTS idx_rfq_activity_logs_rfq ON rfq_activity_logs(rfq_id);

-- 6. rfq_activity_logs(company_id, action_type)
--    Analytics: reporting engine filters WHERE company_id = ? AND action_type = ?
--    Only single-column indexes existed in schema.sql.
CREATE INDEX IF NOT EXISTS idx_rfq_activity_logs_company_action ON rfq_activity_logs(company_id, action_type);

-- 7. documents(rfq_id, company_id, source_type)
--    Hot path: RFQ Detail document validation guards (consolidation, pricing, dept review).
--    Query: WHERE rfq_id = ? AND company_id = ? AND source_type = ?
--    Only single-column idx_documents_rfq(rfq_id) existed. Compound covers the full filter.
CREATE INDEX IF NOT EXISTS idx_documents_rfq_company_source ON documents(rfq_id, company_id, source_type);
