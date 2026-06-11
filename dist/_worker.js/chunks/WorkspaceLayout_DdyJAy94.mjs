globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, d as renderSlot, b as addAttribute, e as renderHead } from './astro/server_CKlUuTrP.mjs';
/* empty css                       */

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(raw || cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const $$WorkspaceLayout = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$WorkspaceLayout;
  const { title, user } = Astro2.props;
  const currentPath = Astro2.url.pathname;
  const navItems = [
    { label: "Dashboard", href: "/workspace", icon: "dashboard" },
    { label: "Projects", href: "/workspace/projects", icon: "projects" },
    { label: "RFQs", href: "/workspace/rfqs", icon: "rfqs" },
    { label: "Calculations", href: "/workspace/calculations", icon: "calculations" },
    { label: "Customers", href: "/workspace/customers", icon: "customers" },
    { label: "Search", href: "/workspace/search", icon: "search" },
    { label: "Settings", href: "/workspace/settings", icon: "settings" }
  ];
  function isActive(href) {
    if (href === "/workspace") return currentPath === "/workspace" || currentPath === "/workspace/";
    return currentPath.startsWith(href);
  }
  return renderTemplate(_a || (_a = __template([`<html lang="en"> <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><script>
      (function() {
        const t = localStorage.getItem('theme');
        if (t === 'light') document.documentElement.classList.add('light');
      })();
    <\/script><link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><title>`, ' \u2014 MfgCal Workspace</title><meta name="robots" content="noindex, nofollow"><link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96">', '</head> <body class="bg-surface text-text font-sans antialiased min-h-screen"> <!-- Mobile Header --> <header class="lg:hidden fixed top-0 left-0 right-0 z-50 bg-surface/95 backdrop-blur-md border-b border-border h-14 flex items-center px-4 justify-between"> <a href="/" class="text-lg font-semibold tracking-tight cursor-pointer" aria-label="Go to MfgCal homepage">MfgCal</a> <div class="flex items-center gap-2"> <!-- Notification Bell --> <div class="relative" id="notif-bell-mobile"> <button type="button" aria-label="Notifications" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors relative"> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"></path></svg> <span id="notif-badge-mobile" class="hidden absolute -top-1 -right-1 w-5 h-5 bg-danger text-white text-[10px] font-bold rounded-full flex items-center justify-center">0</span> </button> </div> <button id="themeToggleMobile" type="button" aria-label="Toggle theme" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors"> <svg class="w-5 h-5 theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"></path></svg> <svg class="w-5 h-5 theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"></path></svg> </button> <button id="mobileMenuBtn" type="button" aria-label="Open menu" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors"> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"></path></svg> </button> </div> </header> <!-- Mobile Nav Overlay --> <div id="mobileNav" class="lg:hidden fixed inset-0 z-50 hidden"> <div class="absolute inset-0 bg-black/50" id="mobileNavOverlay"></div> <nav class="absolute right-0 top-0 bottom-0 w-64 bg-surface-elevated border-l border-border p-4 pt-16"> <button id="mobileNavClose" class="absolute top-4 right-4 p-2" aria-label="Close menu"> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"></path></svg> </button> <ul class="space-y-1"> ', ' </ul> <div class="mt-6 pt-4 border-t border-border"> <div class="px-3 mb-2 text-xs text-text-muted truncate">', '</div> <a href="/workspace/logout" class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-danger hover:bg-danger/10 transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"></path></svg>\nLogout\n</a> </div> </nav> </div> <div class="lg:flex min-h-screen"> <!-- Desktop Sidebar --> <aside class="hidden lg:flex lg:flex-col lg:w-56 lg:fixed lg:inset-y-0 bg-surface-elevated border-r border-border"> <div class="flex items-center h-14 px-4 border-b border-border"> <a href="/" class="text-lg font-semibold tracking-tight cursor-pointer" aria-label="Go to MfgCal homepage">MfgCal</a> <span class="ml-2 text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded font-medium">Workspace</span> <div class="ml-auto relative" id="notif-bell-desktop"> <button type="button" aria-label="Notifications" class="p-1.5 rounded-lg hover:bg-surface-card transition-colors relative"> <svg class="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"></path></svg> <span id="notif-badge-desktop" class="hidden absolute -top-0.5 -right-0.5 w-4 h-4 bg-danger text-white text-[9px] font-bold rounded-full flex items-center justify-center">0</span> </button> </div> </div> <nav class="flex-1 p-3 space-y-1 overflow-y-auto"> ', ' </nav> <div class="p-3 border-t border-border space-y-2"> <a href="/workspace/demo-tour" class="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-colors" title="Launch Demo Tour"> <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>\nPresentation Mode\n</a> <div class="px-3 mb-1 text-xs text-text-muted truncate">', '</div> <div class="px-3 mb-2 text-xs text-text-muted truncate opacity-60">', '</div> <div class="flex items-center gap-2"> <button id="themeToggleDesktop" type="button" aria-label="Toggle theme" class="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs border border-border hover:bg-surface-card transition-colors"> <svg class="w-3.5 h-3.5 theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"></path></svg> <svg class="w-3.5 h-3.5 theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"></path></svg>\nTheme\n</button> <a href="/workspace/logout" class="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs text-danger border border-border hover:bg-danger/10 transition-colors"> <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"></path></svg>\nLogout\n</a> </div> </div> </aside> <!-- Main Content --> <main class="flex-1 lg:ml-56 pt-14 lg:pt-0"> <div class="max-w-7xl mx-auto p-4 lg:p-6"> ', ` </div> </main> </div> <!-- Notification Dropdown (portal-rendered at body level to avoid clipping) --> <div id="notif-overlay" class="hidden fixed inset-0 z-[9998] lg:pointer-events-none"></div> <div id="notif-dropdown" class="hidden fixed z-[9999] bg-surface-elevated border border-border rounded-xl shadow-2xl flex flex-col
      inset-x-0 bottom-0 top-auto max-h-[70vh] rounded-b-none
      lg:inset-auto lg:w-[360px] lg:max-h-[500px] lg:rounded-xl"> <div class="flex items-center justify-between px-4 py-3 border-b border-border shrink-0"> <h3 class="font-semibold text-sm">Notifications</h3> <button id="notif-mark-all" class="text-xs text-primary hover:underline">Mark all read</button> </div> <div id="notif-list" class="overflow-y-auto flex-1 divide-y divide-border"> <p class="p-4 text-sm text-text-muted text-center">No notifications</p> </div> </div> <!-- Toast Container --> <div id="toast-container" class="fixed top-16 right-4 z-[70] space-y-2"></div> <!-- Notification Sound --> <audio id="notif-sound" preload="auto" src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1iZmdsfYaOk5KNhoF8eHd4fICFiYyNjYuIhYKAfn1+f4GDhYeIiIiHhoWEg4KBgYGBgoOEhYaHh4eHhoaFhISDgoGBgICAgICBgYKCg4OEhISEhIODgoKBgYCAgA=="></audio> <script>
      (function() {
        const html = document.documentElement;
        function updateIcons() {
          const isLight = html.classList.contains('light');
          document.querySelectorAll('.theme-sun').forEach(el => el.classList.toggle('hidden', !isLight));
          document.querySelectorAll('.theme-moon').forEach(el => el.classList.toggle('hidden', isLight));
        }
        updateIcons();
        document.querySelectorAll('#themeToggleDesktop, #themeToggleMobile').forEach(btn => {
          btn.addEventListener('click', () => {
            html.classList.toggle('light');
            localStorage.setItem('theme', html.classList.contains('light') ? 'light' : 'dark');
            updateIcons();
          });
        });
        // Mobile menu
        const mobileNav = document.getElementById('mobileNav');
        const mobileMenuBtn = document.getElementById('mobileMenuBtn');
        const mobileNavClose = document.getElementById('mobileNavClose');
        const mobileNavOverlay = document.getElementById('mobileNavOverlay');
        if (mobileMenuBtn && mobileNav) {
          mobileMenuBtn.addEventListener('click', () => mobileNav.classList.remove('hidden'));
          mobileNavClose?.addEventListener('click', () => mobileNav.classList.add('hidden'));
          mobileNavOverlay?.addEventListener('click', () => mobileNav.classList.add('hidden'));
        }

        // Notification System
        const dropdown = document.getElementById('notif-dropdown');
        const notifList = document.getElementById('notif-list');
        const markAllBtn = document.getElementById('notif-mark-all');
        const sound = document.getElementById('notif-sound');
        let isOpen = false;
        let lastCount = parseInt(localStorage.getItem('notif_last_count') || '0');

        function updateBadges(count) {
          ['notif-badge-mobile', 'notif-badge-desktop'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
              el.textContent = count > 9 ? '9+' : String(count);
              el.classList.toggle('hidden', count === 0);
            }
          });
        }

        function renderNotifications(notifications) {
          if (!notifications.length) {
            notifList.innerHTML = '<p class="p-4 text-sm text-text-muted text-center">All caught up!</p>';
            return;
          }
          notifList.innerHTML = notifications.map(n => \`
            <a href="\${n.link || '#'}" class="block px-4 py-3 hover:bg-surface-card transition-colors \${n.is_read ? 'opacity-60' : ''}" data-id="\${n.id}">
              <div class="flex items-start gap-2">
                \${!n.is_read ? '<div class="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0"></div>' : '<div class="w-2 shrink-0"></div>'}
                <div class="min-w-0">
                  <p class="text-sm font-medium truncate">\${n.title}</p>
                  <p class="text-xs text-text-muted mt-0.5">\${n.message}</p>
                  <p class="text-xs text-text-muted/60 mt-1">\${timeAgo(n.created_at)}</p>
                </div>
              </div>
            </a>
          \`).join('');
        }

        function timeAgo(date) {
          const ts = date.endsWith('Z') ? date : date + 'Z';
          const diff = Date.now() - new Date(ts).getTime();
          const mins = Math.floor(diff / 60000);
          if (mins < 1) return 'just now';
          if (mins < 60) return mins + 'm ago';
          const hrs = Math.floor(mins / 60);
          if (hrs < 24) return hrs + 'h ago';
          return Math.floor(hrs / 24) + 'd ago';
        }

        function showToast(title, message) {
          const container = document.getElementById('toast-container');
          const toast = document.createElement('div');
          toast.className = 'px-4 py-3 bg-surface-elevated border border-border rounded-lg shadow-lg text-sm animate-fade-in max-w-xs';
          toast.innerHTML = \`<p class="font-medium">\${title}</p><p class="text-xs text-text-muted mt-0.5">\${message}</p>\`;
          container.appendChild(toast);
          setTimeout(() => { toast.style.opacity = '0'; toast.style.transition = 'opacity 0.3s'; }, 4000);
          setTimeout(() => toast.remove(), 4300);
        }

        async function fetchNotifications() {
          try {
            const res = await fetch('/workspace/notifications');
            if (!res.ok) return;
            const data = await res.json();
            updateBadges(data.unread_count);
            if (isOpen) renderNotifications(data.notifications);

            // Sound + toast for new notifications
            if (data.unread_count > lastCount && lastCount >= 0) {
              const soundEnabled = localStorage.getItem('sound_enabled') !== '0';
              if (soundEnabled && sound) { sound.currentTime = 0; sound.play().catch(() => {}); }
              const newest = data.notifications.find(n => !n.is_read);
              if (newest) showToast(newest.title, newest.message);
            }
            lastCount = data.unread_count;
            localStorage.setItem('notif_last_count', String(data.unread_count));
          } catch (e) {}
        }

        function positionDropdown(bellEl) {
          const isDesktop = window.innerWidth >= 1024;
          if (!isDesktop) {
            // Mobile: full-width bottom drawer
            dropdown.style.top = '';
            dropdown.style.right = '';
            dropdown.style.left = '';
            return;
          }
          // Desktop: position below bell, right-aligned, clamped to viewport
          const rect = bellEl.getBoundingClientRect();
          let top = rect.bottom + 8;
          let right = window.innerWidth - rect.right;
          // Clamp: don't overflow bottom
          const maxTop = window.innerHeight - 520;
          if (top > maxTop) top = Math.max(8, maxTop);
          // Clamp: don't overflow right
          if (right < 8) right = 8;
          // Clamp: don't overflow left (dropdown width ~360px)
          if (window.innerWidth - right - 360 < 8) right = window.innerWidth - 360 - 8;
          dropdown.style.top = top + 'px';
          dropdown.style.right = right + 'px';
          dropdown.style.left = 'auto';
        }

        const overlay = document.getElementById('notif-overlay');

        function toggleDropdown(e) {
          const bell = e.currentTarget.closest('[id^=notif-bell]');
          isOpen = !isOpen;
          dropdown.classList.toggle('hidden', !isOpen);
          overlay.classList.toggle('hidden', !isOpen);
          if (isOpen) {
            positionDropdown(bell);
            fetchNotifications();
          }
        }

        document.querySelectorAll('[id^=notif-bell] button').forEach(btn => {
          btn.addEventListener('click', toggleDropdown);
        });

        overlay.addEventListener('click', () => {
          isOpen = false;
          dropdown.classList.add('hidden');
          overlay.classList.add('hidden');
        });

        document.addEventListener('click', (e) => {
          if (isOpen && !dropdown.contains(e.target) && !e.target.closest('[id^=notif-bell]')) {
            isOpen = false;
            dropdown.classList.add('hidden');
            overlay.classList.add('hidden');
          }
        });

        markAllBtn?.addEventListener('click', async () => {
          await fetch('/workspace/notifications', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'mark_all_read' }),
          });
          fetchNotifications();
        });

        // Poll every 60s
        fetchNotifications();
        setInterval(fetchNotifications, 60000);
      })();
    <\/script> </body> </html>`], [`<html lang="en"> <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><script>
      (function() {
        const t = localStorage.getItem('theme');
        if (t === 'light') document.documentElement.classList.add('light');
      })();
    <\/script><link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><title>`, ' \u2014 MfgCal Workspace</title><meta name="robots" content="noindex, nofollow"><link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96">', '</head> <body class="bg-surface text-text font-sans antialiased min-h-screen"> <!-- Mobile Header --> <header class="lg:hidden fixed top-0 left-0 right-0 z-50 bg-surface/95 backdrop-blur-md border-b border-border h-14 flex items-center px-4 justify-between"> <a href="/" class="text-lg font-semibold tracking-tight cursor-pointer" aria-label="Go to MfgCal homepage">MfgCal</a> <div class="flex items-center gap-2"> <!-- Notification Bell --> <div class="relative" id="notif-bell-mobile"> <button type="button" aria-label="Notifications" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors relative"> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"></path></svg> <span id="notif-badge-mobile" class="hidden absolute -top-1 -right-1 w-5 h-5 bg-danger text-white text-[10px] font-bold rounded-full flex items-center justify-center">0</span> </button> </div> <button id="themeToggleMobile" type="button" aria-label="Toggle theme" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors"> <svg class="w-5 h-5 theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"></path></svg> <svg class="w-5 h-5 theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"></path></svg> </button> <button id="mobileMenuBtn" type="button" aria-label="Open menu" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors"> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"></path></svg> </button> </div> </header> <!-- Mobile Nav Overlay --> <div id="mobileNav" class="lg:hidden fixed inset-0 z-50 hidden"> <div class="absolute inset-0 bg-black/50" id="mobileNavOverlay"></div> <nav class="absolute right-0 top-0 bottom-0 w-64 bg-surface-elevated border-l border-border p-4 pt-16"> <button id="mobileNavClose" class="absolute top-4 right-4 p-2" aria-label="Close menu"> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"></path></svg> </button> <ul class="space-y-1"> ', ' </ul> <div class="mt-6 pt-4 border-t border-border"> <div class="px-3 mb-2 text-xs text-text-muted truncate">', '</div> <a href="/workspace/logout" class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-danger hover:bg-danger/10 transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"></path></svg>\nLogout\n</a> </div> </nav> </div> <div class="lg:flex min-h-screen"> <!-- Desktop Sidebar --> <aside class="hidden lg:flex lg:flex-col lg:w-56 lg:fixed lg:inset-y-0 bg-surface-elevated border-r border-border"> <div class="flex items-center h-14 px-4 border-b border-border"> <a href="/" class="text-lg font-semibold tracking-tight cursor-pointer" aria-label="Go to MfgCal homepage">MfgCal</a> <span class="ml-2 text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded font-medium">Workspace</span> <div class="ml-auto relative" id="notif-bell-desktop"> <button type="button" aria-label="Notifications" class="p-1.5 rounded-lg hover:bg-surface-card transition-colors relative"> <svg class="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"></path></svg> <span id="notif-badge-desktop" class="hidden absolute -top-0.5 -right-0.5 w-4 h-4 bg-danger text-white text-[9px] font-bold rounded-full flex items-center justify-center">0</span> </button> </div> </div> <nav class="flex-1 p-3 space-y-1 overflow-y-auto"> ', ' </nav> <div class="p-3 border-t border-border space-y-2"> <a href="/workspace/demo-tour" class="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-colors" title="Launch Demo Tour"> <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>\nPresentation Mode\n</a> <div class="px-3 mb-1 text-xs text-text-muted truncate">', '</div> <div class="px-3 mb-2 text-xs text-text-muted truncate opacity-60">', '</div> <div class="flex items-center gap-2"> <button id="themeToggleDesktop" type="button" aria-label="Toggle theme" class="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs border border-border hover:bg-surface-card transition-colors"> <svg class="w-3.5 h-3.5 theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"></path></svg> <svg class="w-3.5 h-3.5 theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"></path></svg>\nTheme\n</button> <a href="/workspace/logout" class="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs text-danger border border-border hover:bg-danger/10 transition-colors"> <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"></path></svg>\nLogout\n</a> </div> </div> </aside> <!-- Main Content --> <main class="flex-1 lg:ml-56 pt-14 lg:pt-0"> <div class="max-w-7xl mx-auto p-4 lg:p-6"> ', ` </div> </main> </div> <!-- Notification Dropdown (portal-rendered at body level to avoid clipping) --> <div id="notif-overlay" class="hidden fixed inset-0 z-[9998] lg:pointer-events-none"></div> <div id="notif-dropdown" class="hidden fixed z-[9999] bg-surface-elevated border border-border rounded-xl shadow-2xl flex flex-col
      inset-x-0 bottom-0 top-auto max-h-[70vh] rounded-b-none
      lg:inset-auto lg:w-[360px] lg:max-h-[500px] lg:rounded-xl"> <div class="flex items-center justify-between px-4 py-3 border-b border-border shrink-0"> <h3 class="font-semibold text-sm">Notifications</h3> <button id="notif-mark-all" class="text-xs text-primary hover:underline">Mark all read</button> </div> <div id="notif-list" class="overflow-y-auto flex-1 divide-y divide-border"> <p class="p-4 text-sm text-text-muted text-center">No notifications</p> </div> </div> <!-- Toast Container --> <div id="toast-container" class="fixed top-16 right-4 z-[70] space-y-2"></div> <!-- Notification Sound --> <audio id="notif-sound" preload="auto" src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1iZmdsfYaOk5KNhoF8eHd4fICFiYyNjYuIhYKAfn1+f4GDhYeIiIiHhoWEg4KBgYGBgoOEhYaHh4eHhoaFhISDgoGBgICAgICBgYKCg4OEhISEhIODgoKBgYCAgA=="></audio> <script>
      (function() {
        const html = document.documentElement;
        function updateIcons() {
          const isLight = html.classList.contains('light');
          document.querySelectorAll('.theme-sun').forEach(el => el.classList.toggle('hidden', !isLight));
          document.querySelectorAll('.theme-moon').forEach(el => el.classList.toggle('hidden', isLight));
        }
        updateIcons();
        document.querySelectorAll('#themeToggleDesktop, #themeToggleMobile').forEach(btn => {
          btn.addEventListener('click', () => {
            html.classList.toggle('light');
            localStorage.setItem('theme', html.classList.contains('light') ? 'light' : 'dark');
            updateIcons();
          });
        });
        // Mobile menu
        const mobileNav = document.getElementById('mobileNav');
        const mobileMenuBtn = document.getElementById('mobileMenuBtn');
        const mobileNavClose = document.getElementById('mobileNavClose');
        const mobileNavOverlay = document.getElementById('mobileNavOverlay');
        if (mobileMenuBtn && mobileNav) {
          mobileMenuBtn.addEventListener('click', () => mobileNav.classList.remove('hidden'));
          mobileNavClose?.addEventListener('click', () => mobileNav.classList.add('hidden'));
          mobileNavOverlay?.addEventListener('click', () => mobileNav.classList.add('hidden'));
        }

        // Notification System
        const dropdown = document.getElementById('notif-dropdown');
        const notifList = document.getElementById('notif-list');
        const markAllBtn = document.getElementById('notif-mark-all');
        const sound = document.getElementById('notif-sound');
        let isOpen = false;
        let lastCount = parseInt(localStorage.getItem('notif_last_count') || '0');

        function updateBadges(count) {
          ['notif-badge-mobile', 'notif-badge-desktop'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
              el.textContent = count > 9 ? '9+' : String(count);
              el.classList.toggle('hidden', count === 0);
            }
          });
        }

        function renderNotifications(notifications) {
          if (!notifications.length) {
            notifList.innerHTML = '<p class="p-4 text-sm text-text-muted text-center">All caught up!</p>';
            return;
          }
          notifList.innerHTML = notifications.map(n => \\\`
            <a href="\\\${n.link || '#'}" class="block px-4 py-3 hover:bg-surface-card transition-colors \\\${n.is_read ? 'opacity-60' : ''}" data-id="\\\${n.id}">
              <div class="flex items-start gap-2">
                \\\${!n.is_read ? '<div class="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0"></div>' : '<div class="w-2 shrink-0"></div>'}
                <div class="min-w-0">
                  <p class="text-sm font-medium truncate">\\\${n.title}</p>
                  <p class="text-xs text-text-muted mt-0.5">\\\${n.message}</p>
                  <p class="text-xs text-text-muted/60 mt-1">\\\${timeAgo(n.created_at)}</p>
                </div>
              </div>
            </a>
          \\\`).join('');
        }

        function timeAgo(date) {
          const ts = date.endsWith('Z') ? date : date + 'Z';
          const diff = Date.now() - new Date(ts).getTime();
          const mins = Math.floor(diff / 60000);
          if (mins < 1) return 'just now';
          if (mins < 60) return mins + 'm ago';
          const hrs = Math.floor(mins / 60);
          if (hrs < 24) return hrs + 'h ago';
          return Math.floor(hrs / 24) + 'd ago';
        }

        function showToast(title, message) {
          const container = document.getElementById('toast-container');
          const toast = document.createElement('div');
          toast.className = 'px-4 py-3 bg-surface-elevated border border-border rounded-lg shadow-lg text-sm animate-fade-in max-w-xs';
          toast.innerHTML = \\\`<p class="font-medium">\\\${title}</p><p class="text-xs text-text-muted mt-0.5">\\\${message}</p>\\\`;
          container.appendChild(toast);
          setTimeout(() => { toast.style.opacity = '0'; toast.style.transition = 'opacity 0.3s'; }, 4000);
          setTimeout(() => toast.remove(), 4300);
        }

        async function fetchNotifications() {
          try {
            const res = await fetch('/workspace/notifications');
            if (!res.ok) return;
            const data = await res.json();
            updateBadges(data.unread_count);
            if (isOpen) renderNotifications(data.notifications);

            // Sound + toast for new notifications
            if (data.unread_count > lastCount && lastCount >= 0) {
              const soundEnabled = localStorage.getItem('sound_enabled') !== '0';
              if (soundEnabled && sound) { sound.currentTime = 0; sound.play().catch(() => {}); }
              const newest = data.notifications.find(n => !n.is_read);
              if (newest) showToast(newest.title, newest.message);
            }
            lastCount = data.unread_count;
            localStorage.setItem('notif_last_count', String(data.unread_count));
          } catch (e) {}
        }

        function positionDropdown(bellEl) {
          const isDesktop = window.innerWidth >= 1024;
          if (!isDesktop) {
            // Mobile: full-width bottom drawer
            dropdown.style.top = '';
            dropdown.style.right = '';
            dropdown.style.left = '';
            return;
          }
          // Desktop: position below bell, right-aligned, clamped to viewport
          const rect = bellEl.getBoundingClientRect();
          let top = rect.bottom + 8;
          let right = window.innerWidth - rect.right;
          // Clamp: don't overflow bottom
          const maxTop = window.innerHeight - 520;
          if (top > maxTop) top = Math.max(8, maxTop);
          // Clamp: don't overflow right
          if (right < 8) right = 8;
          // Clamp: don't overflow left (dropdown width ~360px)
          if (window.innerWidth - right - 360 < 8) right = window.innerWidth - 360 - 8;
          dropdown.style.top = top + 'px';
          dropdown.style.right = right + 'px';
          dropdown.style.left = 'auto';
        }

        const overlay = document.getElementById('notif-overlay');

        function toggleDropdown(e) {
          const bell = e.currentTarget.closest('[id^=notif-bell]');
          isOpen = !isOpen;
          dropdown.classList.toggle('hidden', !isOpen);
          overlay.classList.toggle('hidden', !isOpen);
          if (isOpen) {
            positionDropdown(bell);
            fetchNotifications();
          }
        }

        document.querySelectorAll('[id^=notif-bell] button').forEach(btn => {
          btn.addEventListener('click', toggleDropdown);
        });

        overlay.addEventListener('click', () => {
          isOpen = false;
          dropdown.classList.add('hidden');
          overlay.classList.add('hidden');
        });

        document.addEventListener('click', (e) => {
          if (isOpen && !dropdown.contains(e.target) && !e.target.closest('[id^=notif-bell]')) {
            isOpen = false;
            dropdown.classList.add('hidden');
            overlay.classList.add('hidden');
          }
        });

        markAllBtn?.addEventListener('click', async () => {
          await fetch('/workspace/notifications', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'mark_all_read' }),
          });
          fetchNotifications();
        });

        // Poll every 60s
        fetchNotifications();
        setInterval(fetchNotifications, 60000);
      })();
    <\/script> </body> </html>`])), title, renderHead(), navItems.map((item) => renderTemplate`<li> <a${addAttribute(item.href, "href")}${addAttribute(["flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors", isActive(item.href) ? "bg-primary/10 text-primary font-medium" : "text-text-muted hover:text-text hover:bg-surface-card"], "class:list")}> <span class="w-5 h-5 flex items-center justify-center"> ${item.icon === "dashboard" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect></svg>`} ${item.icon === "projects" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path></svg>`} ${item.icon === "rfqs" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>`} ${item.icon === "calculations" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="M4 7V4h16v3M9 20h6M12 4v16"></path></svg>`} ${item.icon === "customers" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"></path></svg>`} ${item.icon === "search" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg>`} ${item.icon === "settings" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"></path></svg>`} </span> ${item.label} </a> </li>`), user.email, navItems.map((item) => renderTemplate`<a${addAttribute(item.href, "href")}${addAttribute(["flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors", isActive(item.href) ? "bg-primary/10 text-primary font-medium" : "text-text-muted hover:text-text hover:bg-surface-card"], "class:list")}> <span class="w-5 h-5 flex items-center justify-center"> ${item.icon === "dashboard" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect></svg>`} ${item.icon === "projects" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path></svg>`} ${item.icon === "rfqs" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>`} ${item.icon === "calculations" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="M4 7V4h16v3M9 20h6M12 4v16"></path></svg>`} ${item.icon === "customers" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"></path></svg>`} ${item.icon === "search" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg>`} ${item.icon === "settings" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"></path></svg>`} </span> ${item.label} </a>`), user.name, user.email, renderSlot($$result, $$slots["default"]));
}, "C:/Sheet Metal Calculator/src/layouts/WorkspaceLayout.astro", void 0);

export { $$WorkspaceLayout as $ };
