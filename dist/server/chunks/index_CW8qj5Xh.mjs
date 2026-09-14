globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, v as defineScriptVars, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/projects/[id]/chat/index.astro
var chat_exports = /* @__PURE__ */ __exportAll({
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
	if (!user.company_id) return Astro.redirect("/workspace/");
	const db = env.DB;
	const projectId = Astro.params.id;
	if (!projectId) return Astro.redirect("/workspace/my-work/");
	const project = await db.prepare(`SELECT id, project_name, project_number FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, user.company_id).first();
	if (!project) return Astro.redirect("/workspace/my-work/");
	const { results: tasks } = await db.prepare(`SELECT id, task_code, task_name FROM project_tasks WHERE project_id = ? AND company_id = ? ORDER BY sequence_no`).bind(projectId, user.company_id).all();
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": `Chat — ${project.project_name}`,
		"user": user
	}, { "default": async ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-[1280px] mx-auto px-4 py-5 space-y-4"><!-- Breadcrumb --><nav class="flex items-center gap-2 text-sm text-text-muted"><a href="/workspace/my-work/" class="hover:text-primary transition-colors">My Work</a><span>›</span><span class="text-text font-medium truncate max-w-[250px]">${project.project_name}</span><span>›</span><span class="text-primary font-medium">Chat</span></nav><!-- Chat + Sidebar Layout --><div class="flex gap-0 lg:gap-4" style="height: calc(100vh - 180px); min-height: 450px;"><!-- Chat Container (left) --><div class="flex-1 min-w-0 bg-surface-card border border-border rounded-xl overflow-hidden flex flex-col"><!-- Chat Header --><div class="flex items-center justify-between px-4 py-3 border-b border-border bg-surface-alt/30"><div class="flex items-center gap-2"><svg class="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"></path></svg><div><h1 class="font-semibold text-sm text-text">Project Chat</h1><p class="text-xs text-text-muted truncate max-w-[300px]">${project.project_number} · ${project.project_name}</p></div></div><!-- Mobile-only attachments toggle --><button id="chat-sidebar-toggle" class="lg:hidden text-xs text-primary hover:text-primary/80 flex items-center gap-1 transition-colors" title="View Chat Attachments"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"></path></svg>Attachments</button></div><!-- Error Banner --><div id="chat-error" class="hidden px-4 py-2 bg-danger/10 text-danger text-sm border-b border-danger/20"></div><!-- Messages Container --><div id="chat-messages-container" class="flex-1 overflow-y-auto px-2 py-4 space-y-1"><div class="flex items-center justify-center h-full text-text-muted"><p class="text-sm">Loading messages...</p></div></div><!-- Mention Dropdown --><div id="chat-mention-dropdown" class="hidden absolute bottom-24 left-4 right-4 max-h-48 overflow-y-auto bg-surface-card border border-border rounded-lg shadow-lg z-50"></div><!-- Task Reference Selector --><div class="border-t border-border px-4 py-2 bg-surface-alt/20"><select id="chat-task-select" class="w-full text-xs bg-transparent text-text-muted border-0 outline-none cursor-pointer p-0"><option value="">Link to task (optional)</option>${(tasks || []).map((t) => renderTemplate`<option${addAttribute(t.id, "value")}>${t.task_code ? `${t.task_code} — ` : ""}${t.task_name}</option>`)}</select></div><!-- Message Composer --><div class="border-t border-border px-4 py-3 bg-surface-card"><div class="flex items-end gap-2"><button id="chat-attach-btn" type="button" class="shrink-0 p-2 text-text-muted hover:text-primary transition-colors rounded-lg hover:bg-primary/10" title="Attach file"><svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"></path></svg></button><input type="file" id="chat-file-input" class="hidden" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip"><textarea id="chat-message-input" rows="1" placeholder="Type a message... (@mention to notify)" class="flex-1 resize-none border border-border rounded-lg px-3 py-2 text-sm bg-surface-elevated text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all max-h-24 overflow-y-auto" style="field-sizing: content;"></textarea><button id="chat-send-btn" type="button" class="shrink-0 p-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50" title="Send message"><svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"></path></svg></button></div></div></div><!-- Attachments Sidebar (right, desktop) --><aside id="chat-sidebar" class="hidden lg:flex flex-col w-[280px] shrink-0 bg-surface-card border border-border rounded-xl overflow-hidden"><!-- Sidebar Header --><div class="px-4 py-3 border-b border-border bg-surface-alt/30"><div class="flex items-center justify-between"><div class="flex items-center gap-2"><svg class="w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"></path></svg><h2 class="text-sm font-semibold text-text">Chat Attachments</h2><span id="chat-sidebar-count" class="hidden text-xs bg-primary/20 text-primary rounded-full px-1.5 py-0.5 font-medium"></span></div><!-- Close button for mobile drawer --><button id="chat-sidebar-close" class="lg:hidden p-1 text-text-muted hover:text-text rounded" title="Close"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><!-- Search Field --><div class="mt-2"><input id="chat-sidebar-search" type="text" placeholder="Search attachments..." class="w-full px-3 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg text-text placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-primary/50"></div></div><!-- Attachment List --><div id="chat-sidebar-list" class="flex-1 overflow-y-auto p-3 space-y-2"><p class="text-xs text-text-muted text-center py-4">Loading attachments...</p></div></aside><!-- Mobile Sidebar Overlay --><div id="chat-sidebar-overlay" class="hidden fixed inset-0 bg-black/50 z-40 lg:hidden"></div></div></div><script src="/js/project-chat.js"><\/script><script>(function(){${defineScriptVars({
		projectId,
		userId: user.id
	})}
    // Initialize chat when page loads
    window._chatCurrentUserId = userId;
    if (window._chatInit) {
      window._chatInit(projectId);
    }

    // ─── Sidebar Attachments ───────────────────────────────────────────────
    (function() {
      let allAttachments = [];
      const sidebar = document.getElementById('chat-sidebar');
      const sidebarList = document.getElementById('chat-sidebar-list');
      const sidebarCount = document.getElementById('chat-sidebar-count');
      const sidebarSearch = document.getElementById('chat-sidebar-search');
      const sidebarToggle = document.getElementById('chat-sidebar-toggle');
      const sidebarClose = document.getElementById('chat-sidebar-close');
      const sidebarOverlay = document.getElementById('chat-sidebar-overlay');

      // Mobile toggle
      if (sidebarToggle) {
        sidebarToggle.addEventListener('click', function() {
          openMobileSidebar();
        });
      }
      if (sidebarClose) {
        sidebarClose.addEventListener('click', function() {
          closeMobileSidebar();
        });
      }
      if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', function() {
          closeMobileSidebar();
        });
      }

      function openMobileSidebar() {
        if (!sidebar || !sidebarOverlay) return;
        sidebar.classList.remove('hidden');
        sidebar.classList.add('fixed', 'top-0', 'right-0', 'bottom-0', 'z-50', 'rounded-none', 'border-l', 'border-r-0', 'border-t-0', 'border-b-0');
        sidebarOverlay.classList.remove('hidden');
        loadSidebarAttachments();
      }

      function closeMobileSidebar() {
        if (!sidebar || !sidebarOverlay) return;
        sidebarOverlay.classList.add('hidden');
        // On mobile, hide sidebar; on desktop keep it visible
        if (window.innerWidth < 1024) {
          sidebar.classList.add('hidden');
          sidebar.classList.remove('fixed', 'top-0', 'right-0', 'bottom-0', 'z-50', 'rounded-none', 'border-l', 'border-r-0', 'border-t-0', 'border-b-0');
        }
      }

      // Search filter
      if (sidebarSearch) {
        sidebarSearch.addEventListener('input', function() {
          const q = sidebarSearch.value.toLowerCase().trim();
          if (!q) {
            renderAttachmentCards(allAttachments);
          } else {
            const filtered = allAttachments.filter(a =>
              (a.original_name || a.file_name || '').toLowerCase().includes(q) ||
              (a.uploaded_by_name || '').toLowerCase().includes(q)
            );
            renderAttachmentCards(filtered);
          }
        });
      }

      // Load attachments
      async function loadSidebarAttachments() {
        if (!sidebarList) return;
        try {
          const res = await fetch('/workspace/api/project-chat?project_id=' + encodeURIComponent(projectId) + '&attachments=true&per_page=50');
          const data = await res.json();
          if (data.success && data.data.attachments.length > 0) {
            allAttachments = data.data.attachments;
            if (sidebarCount) {
              sidebarCount.textContent = allAttachments.length;
              sidebarCount.classList.remove('hidden');
            }
            renderAttachmentCards(allAttachments);
          } else {
            allAttachments = [];
            if (sidebarCount) sidebarCount.classList.add('hidden');
            sidebarList.innerHTML = '<p class="text-xs text-text-muted text-center py-8">No chat attachments yet.</p>';
          }
        } catch (e) {
          sidebarList.innerHTML = '<p class="text-xs text-danger text-center py-4">Failed to load attachments.</p>';
        }
      }

      function renderAttachmentCards(attachments) {
        if (!sidebarList) return;
        if (attachments.length === 0) {
          sidebarList.innerHTML = '<p class="text-xs text-text-muted text-center py-4">No matching attachments.</p>';
          return;
        }
        sidebarList.innerHTML = attachments.map(function(att) {
          const name = att.original_name || att.file_name || 'Untitled';
          const size = formatFileSize(att.file_size);
          const date = formatDate(att.created_at);
          const uploader = att.uploaded_by_name || 'Unknown';
          const downloadUrl = '/workspace/api/project-documents?action=download&document_id=' + att.id;
          const isImage = att.mime_type && att.mime_type.startsWith('image/');
          const icon = isImage ? '' : getFileIcon(name, att.mime_type);

          if (isImage) {
            return '<a href="' + downloadUrl + '" class="block border border-border rounded-lg overflow-hidden hover:border-primary/50 hover:shadow-sm transition-all group" download>' +
              '<div class="aspect-[16/10] bg-surface-alt overflow-hidden">' +
                '<img src="' + downloadUrl + '" alt="' + escapeAttr(name) + '" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" loading="lazy" />' +
              '</div>' +
              '<div class="px-3 py-2">' +
                '<p class="text-sm text-text font-medium truncate" title="' + escapeAttr(name) + '">' + escapeHtml(name) + '</p>' +
                '<p class="text-xs text-text-muted mt-0.5">' + size + ' · ' + escapeHtml(uploader) + ' · ' + date + '</p>' +
              '</div>' +
            '</a>';
          } else {
            return '<a href="' + downloadUrl + '" class="flex items-start gap-3 p-3 border border-border rounded-lg hover:border-primary/50 hover:shadow-sm transition-all" download>' +
              '<div class="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-lg ' + icon.bg + '">' + icon.emoji + '</div>' +
              '<div class="flex-1 min-w-0">' +
                '<p class="text-sm text-text font-medium truncate" title="' + escapeAttr(name) + '">' + escapeHtml(name) + '</p>' +
                '<p class="text-xs text-text-muted mt-0.5">' + size + ' · ' + escapeHtml(uploader) + ' · ' + date + '</p>' +
              '</div>' +
            '</a>';
          }
        }).join('');
      }

      function getFileIcon(filename, mimeType) {
        const ext = (filename.split('.').pop() || '').toLowerCase();
        if (ext === 'pdf' || mimeType === 'application/pdf') return { emoji: '📄', bg: 'bg-red-500/10' };
        if (['xls', 'xlsx', 'csv'].includes(ext)) return { emoji: '📊', bg: 'bg-green-500/10' };
        if (['doc', 'docx'].includes(ext)) return { emoji: '📝', bg: 'bg-blue-500/10' };
        if (['zip', 'rar', '7z'].includes(ext)) return { emoji: '📦', bg: 'bg-amber-500/10' };
        if (['txt', 'log'].includes(ext)) return { emoji: '📃', bg: 'bg-gray-500/10' };
        return { emoji: '📎', bg: 'bg-surface-alt' };
      }

      function formatFileSize(bytes) {
        if (!bytes) return '0 B';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
      }

      function formatDate(dateStr) {
        if (!dateStr) return '';
        try {
          return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
        } catch (e) { return ''; }
      }

      function escapeHtml(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }

      function escapeAttr(str) {
        return escapeHtml(str);
      }

      // Load on page init
      loadSidebarAttachments();

      // Expose refresh for after upload
      window._refreshChatSidebarAttachments = loadSidebarAttachments;

      // Handle resize — normalize sidebar state when crossing breakpoint
      window.addEventListener('resize', function() {
        if (window.innerWidth >= 1024) {
          // Desktop: ensure sidebar is visible, remove mobile classes
          if (sidebar) {
            sidebar.classList.remove('hidden', 'fixed', 'top-0', 'right-0', 'bottom-0', 'z-50', 'rounded-none', 'border-l', 'border-r-0', 'border-t-0', 'border-b-0');
          }
          if (sidebarOverlay) sidebarOverlay.classList.add('hidden');
        }
      });
    })();
  })();<\/script>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/chat/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/chat/index.astro";
var $$url = "/workspace/projects/[id]/chat/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/projects/[id]/chat/index@_@astro
var page = () => chat_exports;
//#endregion
export { page };
