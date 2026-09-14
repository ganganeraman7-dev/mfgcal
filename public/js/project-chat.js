/**
 * Project Chat UI — Client-Side JavaScript
 * Handles message sending, loading, polling, mentions, attachments, read tracking.
 */

(function() {
  'use strict';

  const POLL_INTERVAL = 15000; // 15 seconds
  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

  let chatState = {
    projectId: null,
    messages: [],
    mentionableUsers: [],
    page: 1,
    hasMore: false,
    total: 0,
    loading: false,
    pollTimer: null,
    showMentionDropdown: false,
    mentionFilter: '',
    unreadCount: 0,
    initialized: false,
  };

  // ─── Initialization ─────────────────────────────────────────────────────────

  function initProjectChat(projectId) {
    chatState.projectId = projectId;
    chatState.initialized = true;

    loadMessages();
    loadMentionableUsers();
    setupEventListeners();
    startPolling();
  }

  function destroyProjectChat() {
    stopPolling();
    chatState.initialized = false;
  }

  // ─── API Calls ──────────────────────────────────────────────────────────────

  async function apiGet(params) {
    const url = new URL('/workspace/api/project-chat', window.location.origin);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, value);
    }
    const res = await fetch(url.toString());
    return res.json();
  }

  async function apiPost(body) {
    const res = await fetch('/workspace/api/project-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.json();
  }

  async function apiUpload(formData) {
    const res = await fetch('/workspace/api/project-chat', {
      method: 'POST',
      body: formData,
    });
    return res.json();
  }

  // ─── Message Loading ────────────────────────────────────────────────────────

  async function loadMessages(append = false) {
    if (chatState.loading) return;
    chatState.loading = true;

    try {
      const result = await apiGet({
        project_id: chatState.projectId,
        page: chatState.page,
        per_page: 50,
      });

      if (result.success && result.data) {
        if (append) {
          chatState.messages = [...chatState.messages, ...result.data.messages];
        } else {
          chatState.messages = result.data.messages;
        }
        chatState.total = result.data.total;
        chatState.hasMore = result.data.has_more;
        renderMessages();
      }
    } catch (e) {
      console.error('Failed to load messages:', e);
    } finally {
      chatState.loading = false;
    }
  }

  async function loadOlderMessages() {
    if (!chatState.hasMore || chatState.loading) return;
    chatState.page++;
    await loadMessages(true);
  }

  async function pollForNewMessages() {
    if (!chatState.initialized || !chatState.projectId) return;

    try {
      const result = await apiGet({
        project_id: chatState.projectId,
        page: 1,
        per_page: 50,
      });

      if (result.success && result.data) {
        const newMsgs = result.data.messages;
        if (newMsgs.length > 0 && chatState.messages.length > 0) {
          const latestExisting = chatState.messages[0]?.id;
          const hasNew = newMsgs.some(m => !chatState.messages.find(em => em.id === m.id));
          if (hasNew) {
            chatState.messages = newMsgs;
            chatState.total = result.data.total;
            renderMessages();
          }
        } else if (newMsgs.length > 0 && chatState.messages.length === 0) {
          chatState.messages = newMsgs;
          chatState.total = result.data.total;
          renderMessages();
        }
      }
    } catch (e) {
      // Silent fail on poll
    }
  }

  // ─── Mentionable Users ──────────────────────────────────────────────────────

  async function loadMentionableUsers() {
    try {
      const result = await apiGet({
        project_id: chatState.projectId,
        mentionable: 'true',
      });
      if (result.success && result.data) {
        chatState.mentionableUsers = result.data;
      }
    } catch (e) {
      console.error('Failed to load mentionable users:', e);
    }
  }

  // ─── Send Message ──────────────────────────────────────────────────────────

  async function sendMessage() {
    const input = document.getElementById('chat-message-input');
    const taskSelect = document.getElementById('chat-task-select');
    if (!input) return;

    const text = input.value.trim();
    if (!text) return;

    // Extract mentions
    const mentionRegex = /@\[([^\]]+)\]\(([^)]+)\)/g;
    const mentionedUserIds = [];
    let match;
    while ((match = mentionRegex.exec(text)) !== null) {
      mentionedUserIds.push(match[2]);
    }

    // Convert mention syntax to display format
    const displayText = text.replace(/@\[([^\]]+)\]\(([^)]+)\)/g, '@$1');

    const result = await apiPost({
      action: 'send_message',
      project_id: chatState.projectId,
      message_text: displayText,
      related_task_id: taskSelect?.value || null,
      mentioned_user_ids: mentionedUserIds,
    });

    if (result.success) {
      input.value = '';
      if (taskSelect) taskSelect.value = '';
      hideMentionDropdown();
      // Reload messages
      chatState.page = 1;
      await loadMessages();
      scrollToBottom();
    } else {
      showChatError(result.error || 'Failed to send message');
    }
  }

  // ─── Delete Message ─────────────────────────────────────────────────────────

  async function deleteChatMessage(messageId) {
    if (!confirm('Delete this message?')) return;

    const result = await apiPost({
      action: 'delete_message',
      message_id: messageId,
    });

    if (result.success) {
      chatState.messages = chatState.messages.filter(m => m.id !== messageId);
      renderMessages();
    } else {
      showChatError(result.error || 'Failed to delete message');
    }
  }

  // ─── Mark as Read ──────────────────────────────────────────────────────────

  async function markChatRead() {
    if (!chatState.projectId) return;
    await apiPost({
      action: 'mark_read',
      project_id: chatState.projectId,
    });
    updateUnreadBadge(0);
  }

  // ─── File Upload ────────────────────────────────────────────────────────────

  async function uploadChatAttachment(file, messageId) {
    if (file.size > MAX_FILE_SIZE) {
      showChatError('File too large. Maximum 10MB.');
      return null;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('project_id', chatState.projectId);
    if (messageId) formData.append('message_id', messageId);

    const result = await apiUpload(formData);
    if (result.success) {
      return result.data;
    } else {
      showChatError(result.error || 'Upload failed');
      return null;
    }
  }

  // ─── Polling ────────────────────────────────────────────────────────────────

  function startPolling() {
    stopPolling();
    chatState.pollTimer = setInterval(pollForNewMessages, POLL_INTERVAL);
  }

  function stopPolling() {
    if (chatState.pollTimer) {
      clearInterval(chatState.pollTimer);
      chatState.pollTimer = null;
    }
  }

  // ─── Rendering ──────────────────────────────────────────────────────────────

  function renderMessages() {
    const container = document.getElementById('chat-messages-container');
    if (!container) return;

    if (chatState.messages.length === 0) {
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center h-full text-text-muted py-12">
          <svg class="w-12 h-12 mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"></path>
          </svg>
          <p class="text-sm">No messages yet. Start the conversation!</p>
        </div>
      `;
      return;
    }

    // Messages are returned newest-first from API, but display oldest-first (top to bottom)
    const sorted = [...chatState.messages].reverse();

    let html = '';

    if (chatState.hasMore) {
      html += `<div class="text-center py-3">
        <button onclick="window._chatLoadOlder()" class="text-sm text-primary hover:underline">Load older messages</button>
      </div>`;
    }

    let lastDate = '';
    for (const msg of sorted) {
      const msgDate = new Date(msg.created_at + 'Z').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
      if (msgDate !== lastDate) {
        html += `<div class="flex items-center justify-center my-4">
          <div class="border-t border-border flex-1"></div>
          <span class="px-3 text-xs text-text-muted">${msgDate}</span>
          <div class="border-t border-border flex-1"></div>
        </div>`;
        lastDate = msgDate;
      }

      const time = new Date(msg.created_at + 'Z').toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
      const isCurrentUser = msg.sender_user_id === window._chatCurrentUserId;

      // Process message text — highlight @mentions
      const processedText = escapeHtml(msg.message_text).replace(/@(\w+(?:\s\w+)?)/g, '<span class="text-primary font-medium">@$1</span>');

      html += `<div class="group px-4 py-2 hover:bg-surface-alt/50 rounded-lg transition-colors ${isCurrentUser ? '' : ''}">
        <div class="flex items-start gap-3">
          <div class="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
            ${(msg.sender_name || '?')[0].toUpperCase()}
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-baseline gap-2 flex-wrap">
              <span class="font-semibold text-sm text-text">${escapeHtml(msg.sender_name || 'Unknown')}</span>
              <span class="text-xs text-text-muted">${time}</span>
              ${isCurrentUser ? `<button onclick="window._chatDelete('${msg.id}')" class="opacity-0 group-hover:opacity-100 text-xs text-danger hover:text-danger/80 transition-opacity ml-auto" title="Delete message">✕</button>` : ''}
            </div>
            <div class="text-sm text-text mt-0.5 break-words">${processedText}</div>
            ${msg.related_task_id ? renderTaskReference(msg) : ''}
            ${msg.has_attachments && msg.attachments?.length ? renderAttachments(msg.attachments) : ''}
          </div>
        </div>
      </div>`;
    }

    container.innerHTML = html;
  }

  function renderTaskReference(msg) {
    const taskName = msg.related_task_name || 'Task';
    return `<div class="mt-1.5 inline-flex items-center gap-1.5 text-xs bg-surface-alt border border-border rounded px-2 py-1">
      <svg class="w-3.5 h-3.5 text-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path>
      </svg>
      <span class="text-text-muted">Related:</span>
      <span class="text-primary cursor-pointer hover:underline" onclick="window._chatViewTask && window._chatViewTask('${msg.related_task_id}')">${escapeHtml(taskName)}</span>
    </div>`;
  }

  function renderAttachments(attachments) {
    let html = '<div class="mt-2 flex flex-wrap gap-2">';
    for (const att of attachments) {
      const isImage = att.mime_type && att.mime_type.startsWith('image/');
      const sizeKb = (att.file_size / 1024).toFixed(1);
      html += `<a href="/workspace/api/project-documents?action=download&document_id=${att.id}" 
        class="inline-flex items-center gap-1.5 text-xs bg-surface-alt border border-border rounded px-2 py-1.5 hover:border-primary transition-colors" download>
        ${isImage ? '🖼️' : '📎'}
        <span class="text-text truncate max-w-[150px]">${escapeHtml(att.original_name || att.file_name)}</span>
        <span class="text-text-muted">(${sizeKb}KB)</span>
      </a>`;
    }
    html += '</div>';
    return html;
  }

  // ─── Mention Dropdown ───────────────────────────────────────────────────────

  function showMentionDropdown(filter) {
    const dropdown = document.getElementById('chat-mention-dropdown');
    if (!dropdown) return;

    const filtered = chatState.mentionableUsers.filter(u =>
      u.name.toLowerCase().includes(filter.toLowerCase())
    ).slice(0, 8);

    if (filtered.length === 0) {
      dropdown.classList.add('hidden');
      return;
    }

    dropdown.innerHTML = filtered.map(u => `
      <button type="button" class="w-full text-left px-3 py-2 hover:bg-primary/10 text-sm flex items-center gap-2 transition-colors"
        onclick="window._chatInsertMention('${u.id}', '${escapeHtml(u.name)}')">
        <span class="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-bold">${u.name[0].toUpperCase()}</span>
        <span class="text-text">${escapeHtml(u.name)}</span>
        <span class="text-text-muted text-xs ml-auto">${escapeHtml(u.access_type || '')}</span>
      </button>
    `).join('');

    dropdown.classList.remove('hidden');
    chatState.showMentionDropdown = true;
  }

  function hideMentionDropdown() {
    const dropdown = document.getElementById('chat-mention-dropdown');
    if (dropdown) dropdown.classList.add('hidden');
    chatState.showMentionDropdown = false;
  }

  function insertMention(userId, userName) {
    const input = document.getElementById('chat-message-input');
    if (!input) return;

    // Replace the @partial with full mention
    const value = input.value;
    const cursorPos = input.selectionStart;
    const textBefore = value.substring(0, cursorPos);
    const textAfter = value.substring(cursorPos);

    // Find the last @ before cursor
    const lastAt = textBefore.lastIndexOf('@');
    if (lastAt >= 0) {
      input.value = textBefore.substring(0, lastAt) + `@[${userName}](${userId}) ` + textAfter;
      const newPos = lastAt + `@[${userName}](${userId}) `.length;
      input.setSelectionRange(newPos, newPos);
    }

    hideMentionDropdown();
    input.focus();
  }

  // ─── Event Listeners ────────────────────────────────────────────────────────

  function setupEventListeners() {
    const input = document.getElementById('chat-message-input');
    const sendBtn = document.getElementById('chat-send-btn');
    const fileInput = document.getElementById('chat-file-input');
    const attachBtn = document.getElementById('chat-attach-btn');

    if (input) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendMessage();
        }
      });

      input.addEventListener('input', (e) => {
        const value = input.value;
        const cursorPos = input.selectionStart;
        const textBefore = value.substring(0, cursorPos);

        // Detect @mention trigger
        const mentionMatch = textBefore.match(/@(\w*)$/);
        if (mentionMatch) {
          showMentionDropdown(mentionMatch[1]);
        } else {
          hideMentionDropdown();
        }
      });
    }

    if (sendBtn) {
      sendBtn.addEventListener('click', sendMessage);
    }

    if (attachBtn && fileInput) {
      attachBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        // First send a placeholder message about the attachment, then upload
        const result = await apiPost({
          action: 'send_message',
          project_id: chatState.projectId,
          message_text: `📎 Shared: ${file.name}`,
        });

        if (result.success) {
          await uploadChatAttachment(file, result.data.message_id);
          chatState.page = 1;
          await loadMessages();
          scrollToBottom();
          // Refresh sidebar attachments if available
          if (window._refreshChatSidebarAttachments) window._refreshChatSidebarAttachments();
        }

        fileInput.value = '';
      });
    }

    // Click outside to close mention dropdown
    document.addEventListener('click', (e) => {
      if (chatState.showMentionDropdown) {
        const dropdown = document.getElementById('chat-mention-dropdown');
        if (dropdown && !dropdown.contains(e.target) && e.target.id !== 'chat-message-input') {
          hideMentionDropdown();
        }
      }
    });

    // Mark as read when tab becomes visible
    markChatRead();
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────

  function scrollToBottom() {
    const container = document.getElementById('chat-messages-container');
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function showChatError(msg) {
    const el = document.getElementById('chat-error');
    if (el) {
      el.textContent = msg;
      el.classList.remove('hidden');
      setTimeout(() => el.classList.add('hidden'), 4000);
    }
  }

  function updateUnreadBadge(count) {
    const badge = document.getElementById('chat-unread-badge');
    if (badge) {
      if (count > 0) {
        badge.textContent = count > 99 ? '99+' : count;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }
    chatState.unreadCount = count;
  }

  // ─── Global Exports ─────────────────────────────────────────────────────────

  window._chatInit = initProjectChat;
  window._chatDestroy = destroyProjectChat;
  window._chatLoadOlder = loadOlderMessages;
  window._chatDelete = deleteChatMessage;
  window._chatInsertMention = insertMention;
  window._chatSend = sendMessage;

})();
