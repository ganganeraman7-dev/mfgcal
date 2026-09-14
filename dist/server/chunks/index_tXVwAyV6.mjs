globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/approvals/index.astro
var approvals_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const user = Astro.locals.user;
	if (!user || !user.company_id) return Astro.redirect("/workspace/login/");
	const can = Astro.locals.can;
	if (!can("projects", "view")) return Astro.redirect("/workspace/403");
	const db = env.DB;
	const companyId = user.company_id;
	let pendingCount = 0;
	try {
		pendingCount = (await db.prepare(`SELECT COUNT(*) as count FROM activity_approval_requests
     WHERE company_id = ? AND status = 'pending'
     AND (approver_user_id = ? OR approver_department_id IN (
       SELECT department_id FROM project_team_mappings
       WHERE (primary_owner_id = ? OR backup_owner_id = ?) AND company_id = ?
     ))`).bind(companyId, user.id, user.id, user.id, companyId).first())?.count || 0;
	} catch (e) {
		console.error("[Approvals] pending count query failed:", e);
		pendingCount = 0;
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Approvals — MfgCal",
		"activeNav": "/workspace/approvals/",
		"user": user
	}, { "default": async ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-7xl mx-auto px-4 sm:px-6 py-6"><!-- Page Header --><div class="flex items-center justify-between mb-6"><div><h1 class="text-xl font-semibold text-text">Approvals</h1><p class="text-sm text-text-muted mt-1">Review and approve activities submitted by your team</p></div>${pendingCount > 0 && renderTemplate`<span class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-warning/10 text-warning border border-warning/20 rounded-full text-sm font-medium"><span class="w-2 h-2 bg-warning rounded-full animate-pulse"></span>${pendingCount} pending</span>`}</div><!-- Tabs --><div class="border-b border-border mb-6"><nav class="flex gap-6" aria-label="Approval status tabs"><button data-tab="pending" class="approval-tab pb-3 text-sm font-medium border-b-2 border-primary text-primary" aria-selected="true">Pending${pendingCount > 0 && renderTemplate`<span class="ml-1.5 inline-flex items-center justify-center w-5 h-5 text-[10px] font-bold bg-primary/10 text-primary rounded-full">${pendingCount}</span>`}</button><button data-tab="approved" class="approval-tab pb-3 text-sm font-medium border-b-2 border-transparent text-text-muted hover:text-text" aria-selected="false">Approved</button><button data-tab="rejected" class="approval-tab pb-3 text-sm font-medium border-b-2 border-transparent text-text-muted hover:text-text" aria-selected="false">Rejected</button></nav></div><!-- Approval List --><div id="approvals-list" class="space-y-3"><div class="flex items-center justify-center py-12 text-text-muted"><svg class="animate-spin w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg>Loading approvals...</div></div><!-- Approval Detail Modal --><div id="approval-detail-modal" class="hidden fixed inset-0 z-50"><div class="absolute inset-0 bg-black/50" id="approval-modal-overlay"></div><div class="absolute inset-y-0 right-0 w-full max-w-2xl bg-surface-elevated border-l border-border overflow-y-auto shadow-xl"><div id="approval-detail-content" class="p-6"><!-- Populated by JS --></div></div></div></div><script>
  (function() {
    const currentUserId = document.querySelector('[data-user-id]')?.getAttribute('data-user-id') || '';
    let currentTab = 'pending';
    let currentPage = 1;
    let selectedApprovalId = null;

    // Check URL for approval_id deep link
    const urlParams = new URLSearchParams(window.location.search);
    const deepLinkApprovalId = urlParams.get('approval_id');

    // Tab switching
    document.querySelectorAll('.approval-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        currentTab = btn.getAttribute('data-tab');
        currentPage = 1;
        document.querySelectorAll('.approval-tab').forEach(t => {
          t.classList.remove('border-primary', 'text-primary');
          t.classList.add('border-transparent', 'text-text-muted');
          t.setAttribute('aria-selected', 'false');
        });
        btn.classList.remove('border-transparent', 'text-text-muted');
        btn.classList.add('border-primary', 'text-primary');
        btn.setAttribute('aria-selected', 'true');
        loadApprovals();
      });
    });

    // Load approvals
    async function loadApprovals() {
      const list = document.getElementById('approvals-list');
      list.innerHTML = '<div class="flex items-center justify-center py-12 text-text-muted"><svg class="animate-spin w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>Loading...</div>';

      const statusParam = currentTab === 'all' ? '&status=all' : \`&status=\${currentTab}\`;
      const url = \`/workspace/api/activity-approvals?pending=true\${statusParam}&page=\${currentPage}&per_page=25\`;

      try {
        const res = await fetch(url);
        const json = await res.json();

        if (!json.success || !json.data) {
          list.innerHTML = '<div class="text-center py-12 text-text-muted">Failed to load approvals.</div>';
          return;
        }

        const { items, total, page, total_pages } = json.data;

        if (!items || items.length === 0) {
          const emptyMessages = {
            pending: 'No pending approvals. All caught up! ✓',
            approved: 'No approved activities to display.',
            rejected: 'No rejected activities to display.',
          };
          list.innerHTML = \`<div class="text-center py-12"><p class="text-text-muted text-sm">\${emptyMessages[currentTab] || emptyMessages.pending}</p></div>\`;
          return;
        }

        list.innerHTML = items.map(item => renderApprovalCard(item)).join('') +
          (total_pages > 1 ? renderPagination(page, total_pages, total) : '');

        // Attach click handlers
        list.querySelectorAll('[data-approval-id]').forEach(card => {
          card.addEventListener('click', () => {
            openApprovalDetail(card.getAttribute('data-approval-id'), card.getAttribute('data-task-id'));
          });
        });
      } catch (err) {
        list.innerHTML = '<div class="text-center py-12 text-danger">Error loading approvals.</div>';
        console.error('[Approvals]', err);
      }
    }

    function renderApprovalCard(item) {
      const statusBadge = {
        pending: '<span class="px-2 py-0.5 text-[11px] font-medium rounded-full bg-warning/10 text-warning border border-warning/20">Pending</span>',
        approved: '<span class="px-2 py-0.5 text-[11px] font-medium rounded-full bg-success/10 text-success border border-success/20">Approved</span>',
        rejected: '<span class="px-2 py-0.5 text-[11px] font-medium rounded-full bg-danger/10 text-danger border border-danger/20">Rejected</span>',
      };

      return \`
        <div data-approval-id="\${item.approval_id}" data-task-id="\${item.task_id}" class="group bg-surface-card border border-border rounded-lg p-4 hover:border-primary/30 hover:shadow-sm cursor-pointer transition-all">
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 mb-1">
                <h3 class="text-sm font-semibold text-text truncate">\${escHtml(item.task_name)}</h3>
                \${statusBadge[item.status || 'pending'] || statusBadge.pending}
              </div>
              <p class="text-xs text-text-muted truncate mb-2">\${escHtml(item.project_name)} (\${escHtml(item.project_number || '')})</p>
              <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-text-muted">
                <span>Requested by: <strong class="text-text">\${escHtml(item.requested_by_name)}</strong></span>
                <span>Category: \${escHtml(item.activity_category || '—')}</span>
                <span>\${formatDate(item.requested_at)}</span>
              </div>
            </div>
            <svg class="w-4 h-4 text-text-muted group-hover:text-primary shrink-0 mt-1 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
          </div>
        </div>\`;
    }

    function renderPagination(page, totalPages, total) {
      return \`
        <div class="flex items-center justify-between pt-4 border-t border-border mt-4">
          <span class="text-xs text-text-muted">\${total} total</span>
          <div class="flex gap-2">
            <button onclick="changePage(\${page - 1})" \${page <= 1 ? 'disabled' : ''} class="px-3 py-1.5 text-xs rounded border border-border hover:bg-surface-card disabled:opacity-50 disabled:cursor-not-allowed">Prev</button>
            <span class="px-3 py-1.5 text-xs text-text-muted">Page \${page} of \${totalPages}</span>
            <button onclick="changePage(\${page + 1})" \${page >= totalPages ? 'disabled' : ''} class="px-3 py-1.5 text-xs rounded border border-border hover:bg-surface-card disabled:opacity-50 disabled:cursor-not-allowed">Next</button>
          </div>
        </div>\`;
    }

    window.changePage = function(page) {
      currentPage = page;
      loadApprovals();
    };

    // Open approval detail
    async function openApprovalDetail(approvalId, taskId) {
      selectedApprovalId = approvalId;
      const modal = document.getElementById('approval-detail-modal');
      const content = document.getElementById('approval-detail-content');
      modal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';

      content.innerHTML = '<div class="flex items-center justify-center py-24 text-text-muted"><svg class="animate-spin w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>Loading details...</div>';

      try {
        // Load approval history + can_approve + evidence in parallel
        const [approvalRes, evidenceRes] = await Promise.all([
          fetch(\`/workspace/api/activity-approvals?task_id=\${taskId}&include_can_approve=true\`),
          fetch(\`/workspace/api/activity-evidence?task_id=\${taskId}\`),
        ]);

        const approvalJson = await approvalRes.json();
        const evidenceJson = await evidenceRes.json();

        if (!approvalJson.success) {
          content.innerHTML = '<div class="text-center py-12 text-danger">Failed to load approval details.</div>';
          return;
        }

        const { approvals, can_approve, task: taskConfig, approval_attachments } = approvalJson.data;
        const currentApproval = approvals.find(a => a.id === approvalId) || approvals[approvals.length - 1];
        const evidence = evidenceJson.success ? (evidenceJson.data?.requirements || []) : [];

        // Load activity detail for context
        const activityRes = await fetch(\`/workspace/api/project-activities?action=detail&task_id=\${taskId}\`);
        const activityJson = await activityRes.json();
        const activity = activityJson.success ? activityJson.data : null;

        content.innerHTML = renderApprovalDetail(currentApproval, approvals, evidence, can_approve, activity, taskConfig, approval_attachments || []);

        // Attach action handlers
        attachDetailHandlers(currentApproval, taskId);
      } catch (err) {
        content.innerHTML = '<div class="text-center py-12 text-danger">Error loading details.</div>';
        console.error('[ApprovalDetail]', err);
      }
    }

    function renderApprovalDetail(approval, history, evidence, canApprove, activity, taskConfig, approvalAttachments) {
      const isPending = approval.status === 'pending';
      const isApproved = approval.status === 'approved';
      const isRejected = approval.status === 'rejected';
      approvalAttachments = approvalAttachments || [];

      return \`
        <div class="space-y-6">
          <!-- Header -->
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-semibold text-text">Approval Detail</h2>
            <button id="close-detail-btn" class="p-2 rounded-lg hover:bg-surface-card transition-colors" aria-label="Close">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>

          <!-- Status -->
          <div class="flex items-center gap-3">
            \${isPending ? '<span class="px-3 py-1 text-xs font-semibold rounded-full bg-warning/10 text-warning border border-warning/20">⏳ Pending Approval</span>' : ''}
            \${isApproved ? '<span class="px-3 py-1 text-xs font-semibold rounded-full bg-success/10 text-success border border-success/20">✅ Approved</span>' : ''}
            \${isRejected ? '<span class="px-3 py-1 text-xs font-semibold rounded-full bg-danger/10 text-danger border border-danger/20">❌ Rejected</span>' : ''}
          </div>

          <!-- Project Section -->
          <section class="bg-surface-card border border-border rounded-lg p-4">
            <h3 class="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Project</h3>
            <p class="text-sm font-medium text-text">\${activity ? escHtml(activity.project_name || '') : '—'} \${activity?.project_number ? \`(\${escHtml(activity.project_number)})\` : ''}</p>
          </section>

          <!-- Activity Section -->
          <section class="bg-surface-card border border-border rounded-lg p-4 space-y-3">
            <h3 class="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Activity</h3>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <span class="text-[11px] text-text-muted uppercase">Name</span>
                <p class="text-sm font-medium text-text">\${activity && activity.task ? escHtml(activity.task.task_name || '') : '—'}\${activity && activity.task && activity.task.task_code ? \` (\${escHtml(activity.task.task_code)})\` : ''}</p>
              </div>
              <div>
                <span class="text-[11px] text-text-muted uppercase">Department</span>
                <p class="text-sm text-text">\${activity?.department_name || (activity && activity.task ? activity.task.assigned_department : null) || 'Not assigned'}</p>
              </div>
              <div>
                <span class="text-[11px] text-text-muted uppercase">Assigned To</span>
                <p class="text-sm text-text">\${activity?.assigned_user_name || 'Not assigned'}</p>
              </div>
              <div>
                <span class="text-[11px] text-text-muted uppercase">Status</span>
                <p class="text-sm text-text">\${activity && activity.task ? formatStatus(activity.task.status) : '—'}</p>
              </div>
              <div>
                <span class="text-[11px] text-text-muted uppercase">Planned Start</span>
                <p class="text-sm text-text">\${activity && activity.task && activity.task.planned_start ? formatDate(activity.task.planned_start) : 'Not scheduled'}</p>
              </div>
              <div>
                <span class="text-[11px] text-text-muted uppercase">Planned Finish</span>
                <p class="text-sm text-text">\${activity && activity.task && activity.task.planned_finish ? formatDate(activity.task.planned_finish) : 'Not scheduled'}</p>
              </div>
            </div>
          </section>

          <!-- Evidence Section -->
          <section class="bg-surface-card border border-border rounded-lg p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-xs font-semibold text-text-muted uppercase tracking-wider">Submitted Evidence</h3>
              \${evidence && evidence.length > 0 ? \`<span class="text-[11px] px-2 py-0.5 rounded-full font-medium \${evidence.filter(d => d.is_satisfied).length === evidence.length ? 'bg-success/10 text-success border border-success/20' : 'bg-warning/10 text-warning border border-warning/20'}">✓ \${evidence.filter(d => d.is_satisfied).length}/\${evidence.length} Complete</span>\` : ''}
            </div>
            \${evidence && evidence.length > 0 ? \`
              <div class="space-y-2">
                \${evidence.map(doc => \`
                  <div class="flex items-center justify-between p-2.5 bg-surface rounded-md border border-border/50">
                    <div class="flex items-center gap-2 min-w-0 flex-1">
                      <svg class="w-4 h-4 \${doc.is_satisfied ? 'text-success' : 'text-text-muted'} shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg>
                      <div class="min-w-0 flex-1">
                        <p class="text-xs font-medium text-text truncate">\${escHtml(doc.requirement_label || doc.name || 'Document')}</p>
                        \${doc.satisfied_document_name ? \`<p class="text-[11px] text-primary truncate mt-0.5">\${escHtml(doc.satisfied_document_name)}</p>\` : ''}
                        <p class="text-[10px] text-text-muted">\${escHtml(doc.document_category || doc.category || '')} \${doc.is_satisfied ? '✓ Satisfied' : '○ Required'}</p>
                      </div>
                    </div>
                    \${doc.satisfied_document_id ? \`<a href="/workspace/api/project-documents?action=download&document_id=\${doc.satisfied_document_id}" class="text-xs text-primary hover:underline shrink-0 ml-2 flex items-center gap-1" target="_blank"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>View</a>\` : '<span class="text-[10px] text-text-muted shrink-0">Not uploaded</span>'}
                  </div>
                \`).join('')}
              </div>
            \` : '<p class="text-sm text-text-muted">No evidence requirements for this activity.</p>'}
          </section>

          <!-- Approval Info Section -->
          <section class="bg-surface-card border border-border rounded-lg p-4 space-y-3">
            <h3 class="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Approval</h3>
            <div class="grid grid-cols-2 gap-3">
              \${taskConfig && taskConfig.approval_department_name ? \`
              <div>
                <span class="text-[11px] text-text-muted uppercase">Approval Department</span>
                <p class="text-sm text-text font-medium">\${escHtml(taskConfig.approval_department_name)}</p>
              </div>\` : ''}
              \${taskConfig && taskConfig.approval_user_name ? \`
              <div>
                <span class="text-[11px] text-text-muted uppercase">Approval Person</span>
                <p class="text-sm text-text font-medium">\${escHtml(taskConfig.approval_user_name)}</p>
              </div>\` : ''}
              <div>
                <span class="text-[11px] text-text-muted uppercase">Requested By</span>
                <p class="text-sm text-text">\${escHtml(approval.requested_by_name || approval.requested_by || '—')}</p>
              </div>
              <div>
                <span class="text-[11px] text-text-muted uppercase">Requested At</span>
                <p class="text-sm text-text">\${formatDateTime(approval.requested_at)}</p>
              </div>
              \${approval.decided_at ? \`
                <div>
                  <span class="text-[11px] text-text-muted uppercase">Decision Date</span>
                  <p class="text-sm text-text">\${formatDateTime(approval.decided_at)}</p>
                </div>
              \` : ''}
              \${approval.decision_remarks ? \`
                <div class="col-span-2">
                  <span class="text-[11px] text-text-muted uppercase">\${isRejected ? 'Rejection Reason' : 'Remarks'}</span>
                  <p class="text-sm \${isRejected ? 'text-danger' : 'text-text'} mt-0.5">\${escHtml(approval.decision_remarks)}</p>
                </div>
              \` : ''}
            </div>
          </section>

          <!-- Actions (only for pending + authorized) -->
          \${isPending && canApprove ? \`
            <section class="bg-surface-card border border-border rounded-lg p-4 space-y-4">
              <h3 class="text-xs font-semibold text-text-muted uppercase tracking-wider">Actions</h3>
              <div class="space-y-3">
                <div>
                  <label for="approval-remarks" class="block text-xs font-medium text-text-muted mb-1">Remarks (required for rejection)</label>
                  <textarea id="approval-remarks" rows="3" class="w-full px-3 py-2 text-sm bg-surface border border-border rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none" placeholder="Enter remarks or rejection reason..."></textarea>
                </div>
                <div>
                  <label class="block text-xs font-medium text-text-muted mb-1">Supporting documents <span class="text-text-muted font-normal">(optional, multiple allowed)</span></label>
                  <div id="approval-file-area">
                    <label for="approval-file-input" class="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-text-muted bg-surface border border-border border-dashed rounded-lg cursor-pointer hover:border-primary/50 hover:text-primary transition-colors">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 4v16m8-8H4"/></svg>
                      Add Supporting Document
                    </label>
                    <input type="file" id="approval-file-input" class="hidden" multiple />
                    <div id="approval-files-list" class="mt-2 space-y-1.5"></div>
                    <p class="text-[10px] text-text-muted mt-1">You can upload multiple documents before approving or rejecting.</p>
                  </div>
                </div>
                <div class="flex gap-3">
                  <button id="approve-btn" class="flex-1 px-4 py-2.5 bg-success text-white text-sm font-medium rounded-lg hover:bg-success/90 transition-colors">
                    ✓ Approve
                  </button>
                  <button id="reject-btn" class="flex-1 px-4 py-2.5 bg-danger text-white text-sm font-medium rounded-lg hover:bg-danger/90 transition-colors">
                    ✕ Reject
                  </button>
                </div>
              </div>
            </section>
          \` : ''}

          <!-- Approver Supporting Documents (visible after decision, or when attachments exist, or for authorized approver) -->
          \${(!isPending || approvalAttachments.length > 0 || canApprove) ? \`
            <section class="bg-surface-card border border-border rounded-lg p-4">
              <h3 class="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Approver Supporting Documents</h3>
              \${approvalAttachments.length > 0 ? \`
                <div class="space-y-2">
                  \${approvalAttachments.map(doc => \`
                    <div class="flex items-center justify-between p-2.5 bg-surface rounded-md border border-border/50">
                      <div class="flex items-center gap-2 min-w-0 flex-1">
                        <svg class="w-4 h-4 text-primary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg>
                        <div class="min-w-0 flex-1">
                          <p class="text-xs font-medium text-text truncate">📄 \${escHtml(doc.original_name)}</p>
                          <p class="text-[10px] text-text-muted">\${doc.file_extension ? escHtml(doc.file_extension.toUpperCase()) + ' — ' : ''}\${formatFileSize(doc.file_size)} — \${formatDate(doc.created_at)}</p>
                        </div>
                      </div>
                      <a href="/workspace/api/project-documents?action=download&document_id=\${doc.id}" class="text-xs text-primary hover:underline shrink-0 ml-2 flex items-center gap-1" target="_blank">
                        <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>View
                      </a>
                    </div>
                  \`).join('')}
                </div>
              \` : '<p class="text-xs text-text-muted">No supporting documents uploaded by the approver.</p>'}
            </section>
          \` : ''}

          <!-- Approval History -->
          \${history.length > 1 ? \`
            <section class="bg-surface-card border border-border rounded-lg p-4">
              <h3 class="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">Approval History</h3>
              <div class="space-y-2">
                \${history.map(h => \`
                  <div class="flex items-start gap-2 text-xs">
                    <span class="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 \${h.status === 'approved' ? 'bg-success' : h.status === 'rejected' ? 'bg-danger' : 'bg-warning'}"></span>
                    <div>
                      <span class="font-medium text-text">\${formatStatus(h.status)}</span>
                      <span class="text-text-muted">— \${formatDateTime(h.decided_at || h.requested_at)}</span>
                      \${h.decision_remarks ? \`<p class="text-text-muted mt-0.5">\${escHtml(h.decision_remarks)}</p>\` : ''}
                    </div>
                  </div>
                \`).join('')}
              </div>
            </section>
          \` : ''}
        </div>\`;
    }

    function attachDetailHandlers(approval, taskId) {
      // Close button
      document.getElementById('close-detail-btn')?.addEventListener('click', closeDetail);
      document.getElementById('approval-modal-overlay')?.addEventListener('click', closeDetail);

      // Multiple file upload handling
      const fileInput = document.getElementById('approval-file-input');
      const filesList = document.getElementById('approval-files-list');
      let selectedFiles = []; // Track all selected files

      if (fileInput) {
        fileInput.addEventListener('change', () => {
          if (fileInput.files && fileInput.files.length > 0) {
            for (let i = 0; i < fileInput.files.length; i++) {
              selectedFiles.push(fileInput.files[i]);
            }
            renderFilesList();
            fileInput.value = ''; // Reset input so same file can be re-added
          }
        });
      }

      function renderFilesList() {
        if (!filesList) return;
        if (selectedFiles.length === 0) {
          filesList.innerHTML = '';
          return;
        }
        filesList.innerHTML = selectedFiles.map((f, idx) => \`
          <div class="flex items-center gap-2 p-2 bg-surface rounded-md border border-border/50">
            <svg class="w-4 h-4 text-primary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg>
            <span class="text-xs text-text truncate flex-1">\${escHtml(f.name)} <span class="text-text-muted">(\${formatFileSize(f.size)})</span></span>
            <button type="button" data-remove-idx="\${idx}" class="text-[10px] text-danger hover:underline shrink-0 approval-file-remove-btn">Remove</button>
          </div>
        \`).join('');
        // Attach remove handlers
        filesList.querySelectorAll('.approval-file-remove-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const idx = parseInt(btn.getAttribute('data-remove-idx'));
            selectedFiles.splice(idx, 1);
            renderFilesList();
          });
        });
      }

      // Helper: upload all selected files as approval attachments
      async function uploadApprovalDocuments(projectId) {
        const uploadedIds = [];
        for (const file of selectedFiles) {
          const formData = new FormData();
          formData.append('action', 'upload');
          formData.append('project_id', projectId);
          formData.append('activity_id', taskId);
          formData.append('category', 'approval_attachment');
          formData.append('upload_reason', 'Approval supporting document');
          formData.append('file', file);
          try {
            const res = await fetch('/workspace/api/project-documents', { method: 'POST', body: formData });
            const result = await res.json();
            if (result.success && result.data?.document_id) {
              uploadedIds.push(result.data.document_id);
            }
          } catch (e) {
            console.error('[ApprovalUpload] File upload failed:', file.name, e);
          }
        }
        return uploadedIds;
      }

      // Helper: build request body (JSON only — files uploaded separately)
      function buildRequestBody(actionType, remarks) {
        return {
          body: JSON.stringify({ action: actionType, approval_id: approval.id, remarks }),
          headers: { 'Content-Type': 'application/json' },
        };
      }

      // Approve button
      document.getElementById('approve-btn')?.addEventListener('click', async () => {
        const remarks = document.getElementById('approval-remarks')?.value?.trim() || '';
        const btn = document.getElementById('approve-btn');
        const rejectBtn = document.getElementById('reject-btn');
        btn.disabled = true;
        if (rejectBtn) rejectBtn.disabled = true;
        btn.textContent = 'Approving...';

        try {
          // Upload supporting documents first (if any)
          if (selectedFiles.length > 0) {
            btn.textContent = 'Uploading documents...';
            const projectId = approval.project_id || '';
            await uploadApprovalDocuments(projectId);
          }

          btn.textContent = 'Approving...';
          const { body, headers } = buildRequestBody('approve', remarks);
          const res = await fetch('/workspace/api/activity-approvals', {
            method: 'POST',
            headers,
            body,
          });
          const json = await res.json();
          if (json.success) {
            closeDetail();
            loadApprovals();
          } else {
            alert(json.error || 'Failed to approve');
            btn.disabled = false;
            if (rejectBtn) rejectBtn.disabled = false;
            btn.textContent = '✓ Approve';
          }
        } catch (err) {
          alert('Network error');
          btn.disabled = false;
          if (rejectBtn) rejectBtn.disabled = false;
          btn.textContent = '✓ Approve';
        }
      });

      // Reject button
      document.getElementById('reject-btn')?.addEventListener('click', async () => {
        const remarks = document.getElementById('approval-remarks')?.value?.trim() || '';
        if (!remarks || remarks.length < 10) {
          alert('Rejection reason is required (minimum 10 characters).');
          document.getElementById('approval-remarks')?.focus();
          return;
        }
        const btn = document.getElementById('reject-btn');
        const approveBtn = document.getElementById('approve-btn');
        btn.disabled = true;
        if (approveBtn) approveBtn.disabled = true;
        btn.textContent = 'Rejecting...';

        try {
          // Upload supporting documents first (if any)
          if (selectedFiles.length > 0) {
            btn.textContent = 'Uploading documents...';
            const projectId = approval.project_id || '';
            await uploadApprovalDocuments(projectId);
          }

          btn.textContent = 'Rejecting...';
          const { body, headers } = buildRequestBody('reject', remarks);
          const res = await fetch('/workspace/api/activity-approvals', {
            method: 'POST',
            headers,
            body,
          });
          const json = await res.json();
          if (json.success) {
            closeDetail();
            loadApprovals();
          } else {
            alert(json.error || 'Failed to reject');
            btn.disabled = false;
            if (approveBtn) approveBtn.disabled = false;
            btn.textContent = '✕ Reject';
          }
        } catch (err) {
          alert('Network error');
          btn.disabled = false;
          if (approveBtn) approveBtn.disabled = false;
          btn.textContent = '✕ Reject';
        }
      });
    }

    function closeDetail() {
      document.getElementById('approval-detail-modal').classList.add('hidden');
      document.body.style.overflow = '';
      selectedApprovalId = null;
      // Clean URL if deep-linked
      if (window.history.replaceState) {
        const url = new URL(window.location);
        url.searchParams.delete('approval_id');
        window.history.replaceState({}, '', url.pathname);
      }
    }

    // Utility functions
    function escHtml(str) {
      if (!str) return '';
      return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function formatDate(dateStr) {
      if (!dateStr) return '—';
      try {
        const d = new Date(dateStr.replace(' ', 'T'));
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      } catch { return dateStr; }
    }

    function formatDateTime(dateStr) {
      if (!dateStr) return '—';
      try {
        const d = new Date(dateStr.replace(' ', 'T'));
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
               d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      } catch { return dateStr; }
    }

    function formatStatus(status) {
      if (!status) return '—';
      return status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    }

    function formatFileSize(bytes) {
      if (!bytes || bytes === 0) return '0 B';
      const units = ['B', 'KB', 'MB', 'GB'];
      let idx = 0;
      let size = bytes;
      while (size >= 1024 && idx < units.length - 1) { size /= 1024; idx++; }
      return size.toFixed(idx > 0 ? 1 : 0) + ' ' + units[idx];
    }

    // Initialize
    loadApprovals();

    // Handle deep link
    if (deepLinkApprovalId) {
      // Wait for approvals to load, then open the detail
      setTimeout(async () => {
        // Try to find the task_id for this approval
        try {
          const res = await fetch(\`/workspace/api/activity-approvals?pending=true&status=pending&page=1&per_page=100\`);
          const json = await res.json();
          if (json.success && json.data?.items) {
            const item = json.data.items.find(i => i.approval_id === deepLinkApprovalId);
            if (item) {
              openApprovalDetail(item.approval_id, item.task_id);
            }
          }
        } catch (err) { console.error('[DeepLink]', err); }
      }, 500);
    }
  })();
  <\/script>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/approvals/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/approvals/index.astro";
var $$url = "/workspace/approvals/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/approvals/index@_@astro
var page = () => approvals_exports;
//#endregion
export { page };
