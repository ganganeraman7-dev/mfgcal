globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, f as renderSlot, b as addAttribute, g as renderHead } from './astro/server_BaikB3hC.mjs';
/* empty css                       */
/* empty css                       */

const ftgWorkspace = {
  id: "ftg-dev-portal",
  name: "FTG Development Portal",
  shortName: "FTG",
  basePath: "/workspace/ftg",
  navItems: [
    { label: "Dashboard", href: "/workspace/ftg", icon: "dashboard" },
    { label: "Projects", href: "/workspace/ftg/projects", icon: "projects" },
    { label: "FTGs", href: "/workspace/ftg/ftgs", icon: "rfqs" },
    { label: "Documents", href: "/workspace/ftg/documents", icon: "calculations" },
    { label: "Settings", href: "/workspace/settings", icon: "settings" }
  ]
};

const rfqWorkspace = {
  id: "rfq-tracker",
  name: "RFQ Tracker",
  shortName: "RFQ",
  basePath: "/workspace",
  navItems: [
    { label: "Dashboard", href: "/workspace", icon: "dashboard" },
    { label: "Projects", href: "/workspace/projects", icon: "projects" },
    { label: "RFQs", href: "/workspace/rfqs", icon: "rfqs" },
    { label: "Calculations", href: "/workspace/calculations", icon: "calculations" },
    { label: "Customers", href: "/workspace/customers", icon: "customers" },
    { label: "Search", href: "/workspace/search", icon: "search" },
    { label: "Settings", href: "/workspace/settings", icon: "settings" }
  ]
};
const workspaces = [rfqWorkspace, ftgWorkspace];
function getActiveWorkspace(pathname) {
  if (pathname.startsWith("/workspace/ftg")) return workspaces[1];
  return workspaces[0];
}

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
  const activeWorkspace = getActiveWorkspace(currentPath);
  const navItems = activeWorkspace.navItems;
  function isActive(href) {
    if (href === "/workspace") return currentPath === "/workspace" || currentPath === "/workspace/";
    if (href === "/workspace/ftg") return currentPath === "/workspace/ftg" || currentPath === "/workspace/ftg/";
    return currentPath.startsWith(href);
  }
  return renderTemplate(_a || (_a = __template([`<html lang="en" data-astro-cid-gpqiybiv> <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><script>
      (function() {
        const t = localStorage.getItem('theme');
        if (t === 'light') document.documentElement.classList.add('light');
      })();
    <\/script><link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><title>`, ' \u2014 MfgCal Workspace</title><meta name="robots" content="noindex, nofollow"><link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96">', '</head> <body class="bg-surface text-text font-sans antialiased min-h-screen" data-astro-cid-gpqiybiv> <!-- Mobile Header --> <header class="lg:hidden fixed top-0 left-0 right-0 z-50 bg-surface/95 backdrop-blur-md border-b border-border h-14 flex items-center px-4 justify-between" data-astro-cid-gpqiybiv> <a href="/" class="text-lg font-semibold tracking-tight cursor-pointer" aria-label="Go to MfgCal homepage" data-astro-cid-gpqiybiv>MfgCal</a> <div class="flex items-center gap-2" data-astro-cid-gpqiybiv> <!-- Notification Bell --> <div class="relative" id="notif-bell-mobile" data-astro-cid-gpqiybiv> <button type="button" aria-label="Notifications" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors relative" data-astro-cid-gpqiybiv> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" data-astro-cid-gpqiybiv></path></svg> <span id="notif-badge-mobile" class="hidden absolute -top-1 -right-1 w-5 h-5 bg-danger text-white text-[10px] font-bold rounded-full flex items-center justify-center" data-astro-cid-gpqiybiv>0</span> </button> </div> <button id="themeToggleMobile" type="button" aria-label="Toggle theme" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors" data-astro-cid-gpqiybiv> <svg class="w-5 h-5 theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="5" data-astro-cid-gpqiybiv></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" data-astro-cid-gpqiybiv></path></svg> <svg class="w-5 h-5 theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" data-astro-cid-gpqiybiv></path></svg> </button> <button id="mobileMenuBtn" type="button" aria-label="Open menu" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors" data-astro-cid-gpqiybiv> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M4 6h16M4 12h16M4 18h16" data-astro-cid-gpqiybiv></path></svg> </button> </div> </header> <!-- Mobile Nav Overlay --> <div id="mobileNav" class="lg:hidden fixed inset-0 z-50 hidden" data-astro-cid-gpqiybiv> <div class="absolute inset-0 bg-black/50" id="mobileNavOverlay" data-astro-cid-gpqiybiv></div> <nav class="absolute right-0 top-0 bottom-0 w-64 bg-surface-elevated border-l border-border p-4 pt-16" data-astro-cid-gpqiybiv> <button id="mobileNavClose" class="absolute top-4 right-4 p-2" aria-label="Close menu" data-astro-cid-gpqiybiv> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M6 18L18 6M6 6l12 12" data-astro-cid-gpqiybiv></path></svg> </button> <ul class="space-y-1" data-astro-cid-gpqiybiv> ', ' </ul> <div class="mt-6 pt-4 border-t border-border" data-astro-cid-gpqiybiv> <div class="px-3 mb-2 text-xs text-text-muted truncate" data-astro-cid-gpqiybiv>', '</div> <a href="/workspace/logout" class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-danger hover:bg-danger/10 transition-colors" data-astro-cid-gpqiybiv> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" data-astro-cid-gpqiybiv></path></svg>\nLogout\n</a> </div> </nav> </div> <div class="lg:flex min-h-screen" data-astro-cid-gpqiybiv> <!-- Desktop Sidebar --> <aside id="sidebar" class="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-surface-elevated border-r border-border sidebar-expanded" data-astro-cid-gpqiybiv> <!-- Header / Brand --> <div class="relative flex items-center h-14 px-4 border-b border-border" data-astro-cid-gpqiybiv> <!-- Expanded brand --> <div class="sb-expanded flex items-center gap-2 min-w-0 flex-1" data-astro-cid-gpqiybiv> <a href="/" class="flex flex-col justify-center shrink-0" aria-label="Go to MfgCal homepage" data-astro-cid-gpqiybiv> <span class="text-[15px] font-semibold tracking-tight leading-none" data-astro-cid-gpqiybiv>MfgCal</span> </a> <!-- Workspace Switcher --> <div class="relative" id="workspace-switcher" data-astro-cid-gpqiybiv> <button type="button" id="workspace-switcher-btn" class="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-text-muted hover:text-text hover:bg-surface-card transition-colors border border-border/50" data-astro-cid-gpqiybiv> <span class="truncate max-w-[90px]" data-astro-cid-gpqiybiv>', '</span> <svg class="w-3 h-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M6 9l6 6 6-6" data-astro-cid-gpqiybiv></path></svg> </button> <div id="workspace-switcher-menu" class="hidden absolute top-full left-0 mt-1 w-64 bg-surface-elevated border border-border rounded-lg shadow-xl z-50 py-1" data-astro-cid-gpqiybiv> ', ' </div> </div> </div> <!-- Collapsed brand (logo mark) --> <a href="/" class="sb-collapsed hidden w-full justify-center" aria-label="Go to MfgCal homepage" data-astro-cid-gpqiybiv> <div class="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center" data-astro-cid-gpqiybiv> <span class="text-sm font-bold text-primary leading-none" data-astro-cid-gpqiybiv>M</span> </div> </a> <!-- Notification bell (expanded only) --> <div class="sb-expanded ml-auto relative" id="notif-bell-desktop" data-astro-cid-gpqiybiv> <button type="button" aria-label="Notifications" class="p-1.5 rounded-lg hover:bg-surface-card transition-colors relative" data-astro-cid-gpqiybiv> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" data-astro-cid-gpqiybiv></path></svg> <span id="notif-badge-desktop" class="hidden absolute -top-0.5 -right-0.5 w-4 h-4 bg-danger text-white text-[9px] font-bold rounded-full flex items-center justify-center" data-astro-cid-gpqiybiv>0</span> </button> </div> <!-- Toggle chevron - positioned on sidebar edge --> <button id="sidebarToggle" type="button" aria-label="Toggle sidebar" class="absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-surface-elevated border border-border shadow-sm flex items-center justify-center hover:bg-surface-card transition-colors" data-astro-cid-gpqiybiv> <svg class="w-3.5 h-3.5 text-text-muted sb-collapse-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" data-astro-cid-gpqiybiv><path d="M15 18l-6-6 6-6" data-astro-cid-gpqiybiv></path></svg> <svg class="w-3.5 h-3.5 text-text-muted sb-expand-icon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" data-astro-cid-gpqiybiv><path d="M9 18l6-6-6-6" data-astro-cid-gpqiybiv></path></svg> </button> </div> <!-- Navigation --> <nav class="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto" data-astro-cid-gpqiybiv> ', ' </nav> <!-- Footer --> <div class="px-2 py-2 border-t border-border" data-astro-cid-gpqiybiv> <!-- User Profile (expanded) --> <button type="button" id="profileMenuBtn" class="sb-expanded flex items-center gap-3 px-2 py-2 rounded-lg w-full text-left hover:bg-surface-card/80 transition-colors" aria-label="Profile menu" data-astro-cid-gpqiybiv> <div class="w-8 h-8 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center shrink-0" data-astro-cid-gpqiybiv>', '</div> <div class="min-w-0 flex-1" data-astro-cid-gpqiybiv> <p class="text-[13px] font-medium truncate leading-tight" data-astro-cid-gpqiybiv>', '</p> <p class="text-[11px] text-text-muted truncate leading-tight" data-astro-cid-gpqiybiv>', '</p> </div> </button> <!-- Collapsed: avatar + theme, centered --> <div class="sb-collapsed hidden flex-col items-center gap-1 py-1" data-astro-cid-gpqiybiv> <button type="button" id="profileMenuBtnCollapsed" class="w-10 h-10 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center hover:bg-primary/25 transition-colors" aria-label="Profile menu" data-astro-cid-gpqiybiv>', '</button> <button id="themeToggleDesktopCollapsed" type="button" aria-label="Toggle theme" class="w-10 h-10 rounded-lg flex items-center justify-center text-text-muted hover:text-text hover:bg-surface-card/80 transition-colors" data-astro-cid-gpqiybiv> <svg class="w-[18px] h-[18px] theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="5" data-astro-cid-gpqiybiv></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" data-astro-cid-gpqiybiv></path></svg> <svg class="w-[18px] h-[18px] theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" data-astro-cid-gpqiybiv><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" data-astro-cid-gpqiybiv></path></svg> </button> </div> <!-- Theme Toggle (expanded) --> <button id="themeToggleDesktop" type="button" aria-label="Toggle theme" class="sb-expanded sb-nav-item group flex items-center gap-3 rounded-lg text-[13px] font-medium text-text-muted transition-all duration-150 relative hover:text-text hover:bg-surface-card/80 w-full mt-0.5" data-tooltip="Toggle theme" data-astro-cid-gpqiybiv> <span class="sb-icon w-9 h-9 flex items-center justify-center rounded-lg shrink-0" data-astro-cid-gpqiybiv> <svg class="w-[18px] h-[18px] theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="5" data-astro-cid-gpqiybiv></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" data-astro-cid-gpqiybiv></path></svg> <svg class="w-[18px] h-[18px] theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" data-astro-cid-gpqiybiv><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" data-astro-cid-gpqiybiv></path></svg> </span> <span class="sb-label" data-astro-cid-gpqiybiv>Theme</span> </button> </div> </aside> <!-- Main Content --> <main id="main-content" class="flex-1 pt-14 lg:pt-0 main-expanded" data-astro-cid-gpqiybiv> <div class="max-w-7xl mx-auto p-4 lg:p-6" data-astro-cid-gpqiybiv> ', ' </div> </main> </div>  <!-- Notification Dropdown (portal-rendered at body level to avoid clipping) --> <div id="notif-overlay" class="hidden fixed inset-0 z-[9998] lg:pointer-events-none" data-astro-cid-gpqiybiv></div> <div id="notif-dropdown" class="hidden fixed z-[9999] bg-surface-elevated border border-border rounded-xl shadow-2xl flex flex-col\n      inset-x-0 bottom-0 top-auto max-h-[70vh] rounded-b-none\n      lg:inset-auto lg:w-[360px] lg:max-h-[500px] lg:rounded-xl" data-astro-cid-gpqiybiv> <div class="flex items-center justify-between px-4 py-3 border-b border-border shrink-0" data-astro-cid-gpqiybiv> <h3 class="card-title" data-astro-cid-gpqiybiv>Notifications</h3> <button id="notif-mark-all" class="text-xs text-primary hover:underline" data-astro-cid-gpqiybiv>Mark all read</button> </div> <div id="notif-list" class="overflow-y-auto flex-1 divide-y divide-border" data-astro-cid-gpqiybiv> <p class="p-4 text-sm text-text-muted text-center" data-astro-cid-gpqiybiv>No notifications</p> </div> </div> <!-- Profile Popover (fixed, escapes sidebar overflow) --> <div id="profileMenu" class="hidden fixed z-[9999] w-48 bg-surface-elevated border border-border rounded-lg shadow-2xl py-1" data-astro-cid-gpqiybiv> <div class="px-3 py-2.5 border-b border-border" data-astro-cid-gpqiybiv> <p class="text-[13px] font-medium truncate" data-astro-cid-gpqiybiv>', '</p> <p class="text-[11px] text-text-muted truncate" data-astro-cid-gpqiybiv>', `</p> </div> <a href="/workspace/settings" class="flex items-center gap-2 px-3 py-2.5 text-xs text-text hover:bg-surface-card transition-colors" data-astro-cid-gpqiybiv> <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="3" data-astro-cid-gpqiybiv></circle><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" data-astro-cid-gpqiybiv></path></svg>
Settings
</a> <button type="button" id="themeToggleFromMenu" class="flex items-center gap-2 px-3 py-2.5 text-xs text-text hover:bg-surface-card transition-colors w-full text-left" data-astro-cid-gpqiybiv> <svg class="w-3.5 h-3.5 theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="5" data-astro-cid-gpqiybiv></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" data-astro-cid-gpqiybiv></path></svg> <svg class="w-3.5 h-3.5 theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" data-astro-cid-gpqiybiv></path></svg>
Theme
</button> <div class="border-t border-border my-1" data-astro-cid-gpqiybiv></div> <a href="/workspace/logout" class="flex items-center gap-2 px-3 py-2.5 text-xs text-danger hover:bg-danger/10 transition-colors" data-astro-cid-gpqiybiv> <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" data-astro-cid-gpqiybiv></path></svg>
Logout
</a> </div> <!-- Toast Container --> <div id="toast-container" class="fixed top-16 right-4 z-[70] space-y-2" data-astro-cid-gpqiybiv></div> <!-- Notification Sound --> <audio id="notif-sound" preload="auto" src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1iZmdsfYaOk5KNhoF8eHd4fICFiYyNjYuIhYKAfn1+f4GDhYeIiIiHhoWEg4KBgYGBgoOEhYaHh4eHhoaFhISDgoGBgICAgICBgYKCg4OEhISEhIODgoKBgYCAgA==" data-astro-cid-gpqiybiv></audio> <script>
      (function() {
        // Sidebar collapse/expand
        const sidebar = document.getElementById('sidebar');
        const mainContent = document.getElementById('main-content');
        const toggleBtn = document.getElementById('sidebarToggle');
        const collapsed = localStorage.getItem('sidebar_collapsed') === '1';
        if (collapsed && sidebar) {
          sidebar.classList.remove('sidebar-expanded');
          sidebar.classList.add('sidebar-collapsed');
          mainContent?.classList.remove('main-expanded');
          mainContent?.classList.add('main-collapsed');
        }
        toggleBtn?.addEventListener('click', () => {
          const isCollapsed = sidebar.classList.toggle('sidebar-collapsed');
          sidebar.classList.toggle('sidebar-expanded', !isCollapsed);
          mainContent?.classList.toggle('main-collapsed', isCollapsed);
          mainContent?.classList.toggle('main-expanded', !isCollapsed);
          localStorage.setItem('sidebar_collapsed', isCollapsed ? '1' : '0');
        });

        // Workspace switcher
        const wsSwitcherBtn = document.getElementById('workspace-switcher-btn');
        const wsSwitcherMenu = document.getElementById('workspace-switcher-menu');
        wsSwitcherBtn?.addEventListener('click', (e) => {
          e.stopPropagation();
          const isHidden = wsSwitcherMenu?.classList.contains('hidden');
          wsSwitcherMenu?.classList.toggle('hidden');
          if (isHidden && wsSwitcherBtn && wsSwitcherMenu) {
            const rect = wsSwitcherBtn.getBoundingClientRect();
            wsSwitcherMenu.style.top = (rect.bottom + 4) + 'px';
            wsSwitcherMenu.style.left = rect.left + 'px';
          }
        });
        document.addEventListener('click', (e) => {
          if (!wsSwitcherMenu?.contains(e.target) && e.target !== wsSwitcherBtn) wsSwitcherMenu?.classList.add('hidden');
        });

        // Profile menu
        const profileBtn = document.getElementById('profileMenuBtn');
        const profileBtnCollapsed = document.getElementById('profileMenuBtnCollapsed');
        const profileMenu = document.getElementById('profileMenu');
        function toggleProfileMenu(e) {
          e.stopPropagation();
          const isHidden = profileMenu.classList.contains('hidden');
          if (isHidden) {
            const rect = e.currentTarget.getBoundingClientRect();
            const isCollapsed = sidebar.classList.contains('sidebar-collapsed');
            if (isCollapsed) {
              profileMenu.style.left = (rect.right + 8) + 'px';
              profileMenu.style.bottom = (window.innerHeight - rect.bottom) + 'px';
              profileMenu.style.top = 'auto';
            } else {
              profileMenu.style.left = rect.left + 'px';
              profileMenu.style.bottom = (window.innerHeight - rect.top + 4) + 'px';
              profileMenu.style.top = 'auto';
            }
            profileMenu.classList.remove('hidden');
          } else {
            profileMenu.classList.add('hidden');
          }
        }
        profileBtn?.addEventListener('click', toggleProfileMenu);
        profileBtnCollapsed?.addEventListener('click', toggleProfileMenu);
        document.addEventListener('click', (e) => {
          if (!profileMenu?.contains(e.target) && e.target !== profileBtn && !profileBtn?.contains(e.target) && e.target !== profileBtnCollapsed && !profileBtnCollapsed?.contains(e.target)) profileMenu?.classList.add('hidden');
        });

        const html = document.documentElement;
        function updateIcons() {
          const isLight = html.classList.contains('light');
          document.querySelectorAll('.theme-sun').forEach(el => el.classList.toggle('hidden', !isLight));
          document.querySelectorAll('.theme-moon').forEach(el => el.classList.toggle('hidden', isLight));
        }
        updateIcons();
        document.querySelectorAll('#themeToggleDesktop, #themeToggleDesktopCollapsed, #themeToggleMobile, #themeToggleFromMenu').forEach(btn => {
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
    <\/script> </body> </html>`], [`<html lang="en" data-astro-cid-gpqiybiv> <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><script>
      (function() {
        const t = localStorage.getItem('theme');
        if (t === 'light') document.documentElement.classList.add('light');
      })();
    <\/script><link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><title>`, ' \u2014 MfgCal Workspace</title><meta name="robots" content="noindex, nofollow"><link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96">', '</head> <body class="bg-surface text-text font-sans antialiased min-h-screen" data-astro-cid-gpqiybiv> <!-- Mobile Header --> <header class="lg:hidden fixed top-0 left-0 right-0 z-50 bg-surface/95 backdrop-blur-md border-b border-border h-14 flex items-center px-4 justify-between" data-astro-cid-gpqiybiv> <a href="/" class="text-lg font-semibold tracking-tight cursor-pointer" aria-label="Go to MfgCal homepage" data-astro-cid-gpqiybiv>MfgCal</a> <div class="flex items-center gap-2" data-astro-cid-gpqiybiv> <!-- Notification Bell --> <div class="relative" id="notif-bell-mobile" data-astro-cid-gpqiybiv> <button type="button" aria-label="Notifications" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors relative" data-astro-cid-gpqiybiv> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" data-astro-cid-gpqiybiv></path></svg> <span id="notif-badge-mobile" class="hidden absolute -top-1 -right-1 w-5 h-5 bg-danger text-white text-[10px] font-bold rounded-full flex items-center justify-center" data-astro-cid-gpqiybiv>0</span> </button> </div> <button id="themeToggleMobile" type="button" aria-label="Toggle theme" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors" data-astro-cid-gpqiybiv> <svg class="w-5 h-5 theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="5" data-astro-cid-gpqiybiv></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" data-astro-cid-gpqiybiv></path></svg> <svg class="w-5 h-5 theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" data-astro-cid-gpqiybiv></path></svg> </button> <button id="mobileMenuBtn" type="button" aria-label="Open menu" class="p-2 rounded-lg border border-border hover:bg-surface-card transition-colors" data-astro-cid-gpqiybiv> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M4 6h16M4 12h16M4 18h16" data-astro-cid-gpqiybiv></path></svg> </button> </div> </header> <!-- Mobile Nav Overlay --> <div id="mobileNav" class="lg:hidden fixed inset-0 z-50 hidden" data-astro-cid-gpqiybiv> <div class="absolute inset-0 bg-black/50" id="mobileNavOverlay" data-astro-cid-gpqiybiv></div> <nav class="absolute right-0 top-0 bottom-0 w-64 bg-surface-elevated border-l border-border p-4 pt-16" data-astro-cid-gpqiybiv> <button id="mobileNavClose" class="absolute top-4 right-4 p-2" aria-label="Close menu" data-astro-cid-gpqiybiv> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M6 18L18 6M6 6l12 12" data-astro-cid-gpqiybiv></path></svg> </button> <ul class="space-y-1" data-astro-cid-gpqiybiv> ', ' </ul> <div class="mt-6 pt-4 border-t border-border" data-astro-cid-gpqiybiv> <div class="px-3 mb-2 text-xs text-text-muted truncate" data-astro-cid-gpqiybiv>', '</div> <a href="/workspace/logout" class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-danger hover:bg-danger/10 transition-colors" data-astro-cid-gpqiybiv> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" data-astro-cid-gpqiybiv></path></svg>\nLogout\n</a> </div> </nav> </div> <div class="lg:flex min-h-screen" data-astro-cid-gpqiybiv> <!-- Desktop Sidebar --> <aside id="sidebar" class="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-surface-elevated border-r border-border sidebar-expanded" data-astro-cid-gpqiybiv> <!-- Header / Brand --> <div class="relative flex items-center h-14 px-4 border-b border-border" data-astro-cid-gpqiybiv> <!-- Expanded brand --> <div class="sb-expanded flex items-center gap-2 min-w-0 flex-1" data-astro-cid-gpqiybiv> <a href="/" class="flex flex-col justify-center shrink-0" aria-label="Go to MfgCal homepage" data-astro-cid-gpqiybiv> <span class="text-[15px] font-semibold tracking-tight leading-none" data-astro-cid-gpqiybiv>MfgCal</span> </a> <!-- Workspace Switcher --> <div class="relative" id="workspace-switcher" data-astro-cid-gpqiybiv> <button type="button" id="workspace-switcher-btn" class="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-text-muted hover:text-text hover:bg-surface-card transition-colors border border-border/50" data-astro-cid-gpqiybiv> <span class="truncate max-w-[90px]" data-astro-cid-gpqiybiv>', '</span> <svg class="w-3 h-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M6 9l6 6 6-6" data-astro-cid-gpqiybiv></path></svg> </button> <div id="workspace-switcher-menu" class="hidden absolute top-full left-0 mt-1 w-64 bg-surface-elevated border border-border rounded-lg shadow-xl z-50 py-1" data-astro-cid-gpqiybiv> ', ' </div> </div> </div> <!-- Collapsed brand (logo mark) --> <a href="/" class="sb-collapsed hidden w-full justify-center" aria-label="Go to MfgCal homepage" data-astro-cid-gpqiybiv> <div class="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center" data-astro-cid-gpqiybiv> <span class="text-sm font-bold text-primary leading-none" data-astro-cid-gpqiybiv>M</span> </div> </a> <!-- Notification bell (expanded only) --> <div class="sb-expanded ml-auto relative" id="notif-bell-desktop" data-astro-cid-gpqiybiv> <button type="button" aria-label="Notifications" class="p-1.5 rounded-lg hover:bg-surface-card transition-colors relative" data-astro-cid-gpqiybiv> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" data-astro-cid-gpqiybiv></path></svg> <span id="notif-badge-desktop" class="hidden absolute -top-0.5 -right-0.5 w-4 h-4 bg-danger text-white text-[9px] font-bold rounded-full flex items-center justify-center" data-astro-cid-gpqiybiv>0</span> </button> </div> <!-- Toggle chevron - positioned on sidebar edge --> <button id="sidebarToggle" type="button" aria-label="Toggle sidebar" class="absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-surface-elevated border border-border shadow-sm flex items-center justify-center hover:bg-surface-card transition-colors" data-astro-cid-gpqiybiv> <svg class="w-3.5 h-3.5 text-text-muted sb-collapse-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" data-astro-cid-gpqiybiv><path d="M15 18l-6-6 6-6" data-astro-cid-gpqiybiv></path></svg> <svg class="w-3.5 h-3.5 text-text-muted sb-expand-icon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" data-astro-cid-gpqiybiv><path d="M9 18l6-6-6-6" data-astro-cid-gpqiybiv></path></svg> </button> </div> <!-- Navigation --> <nav class="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto" data-astro-cid-gpqiybiv> ', ' </nav> <!-- Footer --> <div class="px-2 py-2 border-t border-border" data-astro-cid-gpqiybiv> <!-- User Profile (expanded) --> <button type="button" id="profileMenuBtn" class="sb-expanded flex items-center gap-3 px-2 py-2 rounded-lg w-full text-left hover:bg-surface-card/80 transition-colors" aria-label="Profile menu" data-astro-cid-gpqiybiv> <div class="w-8 h-8 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center shrink-0" data-astro-cid-gpqiybiv>', '</div> <div class="min-w-0 flex-1" data-astro-cid-gpqiybiv> <p class="text-[13px] font-medium truncate leading-tight" data-astro-cid-gpqiybiv>', '</p> <p class="text-[11px] text-text-muted truncate leading-tight" data-astro-cid-gpqiybiv>', '</p> </div> </button> <!-- Collapsed: avatar + theme, centered --> <div class="sb-collapsed hidden flex-col items-center gap-1 py-1" data-astro-cid-gpqiybiv> <button type="button" id="profileMenuBtnCollapsed" class="w-10 h-10 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center hover:bg-primary/25 transition-colors" aria-label="Profile menu" data-astro-cid-gpqiybiv>', '</button> <button id="themeToggleDesktopCollapsed" type="button" aria-label="Toggle theme" class="w-10 h-10 rounded-lg flex items-center justify-center text-text-muted hover:text-text hover:bg-surface-card/80 transition-colors" data-astro-cid-gpqiybiv> <svg class="w-[18px] h-[18px] theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="5" data-astro-cid-gpqiybiv></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" data-astro-cid-gpqiybiv></path></svg> <svg class="w-[18px] h-[18px] theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" data-astro-cid-gpqiybiv><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" data-astro-cid-gpqiybiv></path></svg> </button> </div> <!-- Theme Toggle (expanded) --> <button id="themeToggleDesktop" type="button" aria-label="Toggle theme" class="sb-expanded sb-nav-item group flex items-center gap-3 rounded-lg text-[13px] font-medium text-text-muted transition-all duration-150 relative hover:text-text hover:bg-surface-card/80 w-full mt-0.5" data-tooltip="Toggle theme" data-astro-cid-gpqiybiv> <span class="sb-icon w-9 h-9 flex items-center justify-center rounded-lg shrink-0" data-astro-cid-gpqiybiv> <svg class="w-[18px] h-[18px] theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="5" data-astro-cid-gpqiybiv></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" data-astro-cid-gpqiybiv></path></svg> <svg class="w-[18px] h-[18px] theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" data-astro-cid-gpqiybiv><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" data-astro-cid-gpqiybiv></path></svg> </span> <span class="sb-label" data-astro-cid-gpqiybiv>Theme</span> </button> </div> </aside> <!-- Main Content --> <main id="main-content" class="flex-1 pt-14 lg:pt-0 main-expanded" data-astro-cid-gpqiybiv> <div class="max-w-7xl mx-auto p-4 lg:p-6" data-astro-cid-gpqiybiv> ', ' </div> </main> </div>  <!-- Notification Dropdown (portal-rendered at body level to avoid clipping) --> <div id="notif-overlay" class="hidden fixed inset-0 z-[9998] lg:pointer-events-none" data-astro-cid-gpqiybiv></div> <div id="notif-dropdown" class="hidden fixed z-[9999] bg-surface-elevated border border-border rounded-xl shadow-2xl flex flex-col\n      inset-x-0 bottom-0 top-auto max-h-[70vh] rounded-b-none\n      lg:inset-auto lg:w-[360px] lg:max-h-[500px] lg:rounded-xl" data-astro-cid-gpqiybiv> <div class="flex items-center justify-between px-4 py-3 border-b border-border shrink-0" data-astro-cid-gpqiybiv> <h3 class="card-title" data-astro-cid-gpqiybiv>Notifications</h3> <button id="notif-mark-all" class="text-xs text-primary hover:underline" data-astro-cid-gpqiybiv>Mark all read</button> </div> <div id="notif-list" class="overflow-y-auto flex-1 divide-y divide-border" data-astro-cid-gpqiybiv> <p class="p-4 text-sm text-text-muted text-center" data-astro-cid-gpqiybiv>No notifications</p> </div> </div> <!-- Profile Popover (fixed, escapes sidebar overflow) --> <div id="profileMenu" class="hidden fixed z-[9999] w-48 bg-surface-elevated border border-border rounded-lg shadow-2xl py-1" data-astro-cid-gpqiybiv> <div class="px-3 py-2.5 border-b border-border" data-astro-cid-gpqiybiv> <p class="text-[13px] font-medium truncate" data-astro-cid-gpqiybiv>', '</p> <p class="text-[11px] text-text-muted truncate" data-astro-cid-gpqiybiv>', `</p> </div> <a href="/workspace/settings" class="flex items-center gap-2 px-3 py-2.5 text-xs text-text hover:bg-surface-card transition-colors" data-astro-cid-gpqiybiv> <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="3" data-astro-cid-gpqiybiv></circle><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" data-astro-cid-gpqiybiv></path></svg>
Settings
</a> <button type="button" id="themeToggleFromMenu" class="flex items-center gap-2 px-3 py-2.5 text-xs text-text hover:bg-surface-card transition-colors w-full text-left" data-astro-cid-gpqiybiv> <svg class="w-3.5 h-3.5 theme-sun hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="5" data-astro-cid-gpqiybiv></circle><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" data-astro-cid-gpqiybiv></path></svg> <svg class="w-3.5 h-3.5 theme-moon hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" data-astro-cid-gpqiybiv></path></svg>
Theme
</button> <div class="border-t border-border my-1" data-astro-cid-gpqiybiv></div> <a href="/workspace/logout" class="flex items-center gap-2 px-3 py-2.5 text-xs text-danger hover:bg-danger/10 transition-colors" data-astro-cid-gpqiybiv> <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpqiybiv><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" data-astro-cid-gpqiybiv></path></svg>
Logout
</a> </div> <!-- Toast Container --> <div id="toast-container" class="fixed top-16 right-4 z-[70] space-y-2" data-astro-cid-gpqiybiv></div> <!-- Notification Sound --> <audio id="notif-sound" preload="auto" src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1iZmdsfYaOk5KNhoF8eHd4fICFiYyNjYuIhYKAfn1+f4GDhYeIiIiHhoWEg4KBgYGBgoOEhYaHh4eHhoaFhISDgoGBgICAgICBgYKCg4OEhISEhIODgoKBgYCAgA==" data-astro-cid-gpqiybiv></audio> <script>
      (function() {
        // Sidebar collapse/expand
        const sidebar = document.getElementById('sidebar');
        const mainContent = document.getElementById('main-content');
        const toggleBtn = document.getElementById('sidebarToggle');
        const collapsed = localStorage.getItem('sidebar_collapsed') === '1';
        if (collapsed && sidebar) {
          sidebar.classList.remove('sidebar-expanded');
          sidebar.classList.add('sidebar-collapsed');
          mainContent?.classList.remove('main-expanded');
          mainContent?.classList.add('main-collapsed');
        }
        toggleBtn?.addEventListener('click', () => {
          const isCollapsed = sidebar.classList.toggle('sidebar-collapsed');
          sidebar.classList.toggle('sidebar-expanded', !isCollapsed);
          mainContent?.classList.toggle('main-collapsed', isCollapsed);
          mainContent?.classList.toggle('main-expanded', !isCollapsed);
          localStorage.setItem('sidebar_collapsed', isCollapsed ? '1' : '0');
        });

        // Workspace switcher
        const wsSwitcherBtn = document.getElementById('workspace-switcher-btn');
        const wsSwitcherMenu = document.getElementById('workspace-switcher-menu');
        wsSwitcherBtn?.addEventListener('click', (e) => {
          e.stopPropagation();
          const isHidden = wsSwitcherMenu?.classList.contains('hidden');
          wsSwitcherMenu?.classList.toggle('hidden');
          if (isHidden && wsSwitcherBtn && wsSwitcherMenu) {
            const rect = wsSwitcherBtn.getBoundingClientRect();
            wsSwitcherMenu.style.top = (rect.bottom + 4) + 'px';
            wsSwitcherMenu.style.left = rect.left + 'px';
          }
        });
        document.addEventListener('click', (e) => {
          if (!wsSwitcherMenu?.contains(e.target) && e.target !== wsSwitcherBtn) wsSwitcherMenu?.classList.add('hidden');
        });

        // Profile menu
        const profileBtn = document.getElementById('profileMenuBtn');
        const profileBtnCollapsed = document.getElementById('profileMenuBtnCollapsed');
        const profileMenu = document.getElementById('profileMenu');
        function toggleProfileMenu(e) {
          e.stopPropagation();
          const isHidden = profileMenu.classList.contains('hidden');
          if (isHidden) {
            const rect = e.currentTarget.getBoundingClientRect();
            const isCollapsed = sidebar.classList.contains('sidebar-collapsed');
            if (isCollapsed) {
              profileMenu.style.left = (rect.right + 8) + 'px';
              profileMenu.style.bottom = (window.innerHeight - rect.bottom) + 'px';
              profileMenu.style.top = 'auto';
            } else {
              profileMenu.style.left = rect.left + 'px';
              profileMenu.style.bottom = (window.innerHeight - rect.top + 4) + 'px';
              profileMenu.style.top = 'auto';
            }
            profileMenu.classList.remove('hidden');
          } else {
            profileMenu.classList.add('hidden');
          }
        }
        profileBtn?.addEventListener('click', toggleProfileMenu);
        profileBtnCollapsed?.addEventListener('click', toggleProfileMenu);
        document.addEventListener('click', (e) => {
          if (!profileMenu?.contains(e.target) && e.target !== profileBtn && !profileBtn?.contains(e.target) && e.target !== profileBtnCollapsed && !profileBtnCollapsed?.contains(e.target)) profileMenu?.classList.add('hidden');
        });

        const html = document.documentElement;
        function updateIcons() {
          const isLight = html.classList.contains('light');
          document.querySelectorAll('.theme-sun').forEach(el => el.classList.toggle('hidden', !isLight));
          document.querySelectorAll('.theme-moon').forEach(el => el.classList.toggle('hidden', isLight));
        }
        updateIcons();
        document.querySelectorAll('#themeToggleDesktop, #themeToggleDesktopCollapsed, #themeToggleMobile, #themeToggleFromMenu').forEach(btn => {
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
    <\/script> </body> </html>`])), title, renderHead(), navItems.map((item) => renderTemplate`<li data-astro-cid-gpqiybiv> <a${addAttribute(item.href, "href")}${addAttribute(["flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors", isActive(item.href) ? "bg-primary/10 text-primary font-medium" : "text-text-muted hover:text-text hover:bg-surface-card"], "class:list")} data-astro-cid-gpqiybiv> <span class="w-5 h-5 flex items-center justify-center" data-astro-cid-gpqiybiv> ${item.icon === "dashboard" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4" data-astro-cid-gpqiybiv><rect x="3" y="3" width="7" height="7" rx="1" data-astro-cid-gpqiybiv></rect><rect x="14" y="3" width="7" height="7" rx="1" data-astro-cid-gpqiybiv></rect><rect x="3" y="14" width="7" height="7" rx="1" data-astro-cid-gpqiybiv></rect><rect x="14" y="14" width="7" height="7" rx="1" data-astro-cid-gpqiybiv></rect></svg>`} ${item.icon === "projects" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4" data-astro-cid-gpqiybiv><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" data-astro-cid-gpqiybiv></path></svg>`} ${item.icon === "rfqs" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4" data-astro-cid-gpqiybiv><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" data-astro-cid-gpqiybiv></path></svg>`} ${item.icon === "calculations" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4" data-astro-cid-gpqiybiv><path d="M4 7V4h16v3M9 20h6M12 4v16" data-astro-cid-gpqiybiv></path></svg>`} ${item.icon === "customers" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4" data-astro-cid-gpqiybiv><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" data-astro-cid-gpqiybiv></path><circle cx="9" cy="7" r="4" data-astro-cid-gpqiybiv></circle><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" data-astro-cid-gpqiybiv></path></svg>`} ${item.icon === "search" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4" data-astro-cid-gpqiybiv><circle cx="11" cy="11" r="8" data-astro-cid-gpqiybiv></circle><path d="M21 21l-4.35-4.35" data-astro-cid-gpqiybiv></path></svg>`} ${item.icon === "settings" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" class="w-4 h-4" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="3" data-astro-cid-gpqiybiv></circle><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" data-astro-cid-gpqiybiv></path></svg>`} </span> ${item.label} </a> </li>`), user.email, activeWorkspace.shortName, workspaces.map((ws) => renderTemplate`<a${addAttribute(ws.basePath, "href")}${addAttribute(["flex items-center gap-2 px-3 py-2 text-xs transition-colors", ws.id === activeWorkspace.id ? "bg-primary/10 text-primary font-medium" : "text-text-muted hover:text-text hover:bg-surface-card"], "class:list")} data-astro-cid-gpqiybiv> <span class="w-5 h-5 rounded bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary shrink-0" data-astro-cid-gpqiybiv>${ws.shortName.charAt(0)}</span> <span data-astro-cid-gpqiybiv>${ws.name}</span> ${ws.id === activeWorkspace.id && renderTemplate`<svg class="w-3.5 h-3.5 ml-auto shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" data-astro-cid-gpqiybiv><path d="M5 13l4 4L19 7" data-astro-cid-gpqiybiv></path></svg>`} </a>`), navItems.map((item) => renderTemplate`<a${addAttribute(item.href, "href")}${addAttribute(["sb-nav-item group flex items-center gap-3 rounded-lg text-[13px] font-medium transition-all duration-150 relative", isActive(item.href) ? "bg-primary/10 text-primary" : "text-text-muted hover:text-text hover:bg-surface-card/80"], "class:list")}${addAttribute(item.label, "data-tooltip")} data-astro-cid-gpqiybiv> <span class="sb-icon w-9 h-9 flex items-center justify-center rounded-lg shrink-0 transition-colors" data-astro-cid-gpqiybiv> ${item.icon === "dashboard" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" class="w-[18px] h-[18px]" data-astro-cid-gpqiybiv><rect x="3" y="3" width="7" height="7" rx="1.5" data-astro-cid-gpqiybiv></rect><rect x="14" y="3" width="7" height="7" rx="1.5" data-astro-cid-gpqiybiv></rect><rect x="3" y="14" width="7" height="7" rx="1.5" data-astro-cid-gpqiybiv></rect><rect x="14" y="14" width="7" height="7" rx="1.5" data-astro-cid-gpqiybiv></rect></svg>`} ${item.icon === "projects" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" class="w-[18px] h-[18px]" data-astro-cid-gpqiybiv><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" data-astro-cid-gpqiybiv></path></svg>`} ${item.icon === "rfqs" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" class="w-[18px] h-[18px]" data-astro-cid-gpqiybiv><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" data-astro-cid-gpqiybiv></path></svg>`} ${item.icon === "calculations" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" class="w-[18px] h-[18px]" data-astro-cid-gpqiybiv><path d="M4 7V4h16v3M9 20h6M12 4v16" data-astro-cid-gpqiybiv></path></svg>`} ${item.icon === "customers" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" class="w-[18px] h-[18px]" data-astro-cid-gpqiybiv><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" data-astro-cid-gpqiybiv></path><circle cx="9" cy="7" r="4" data-astro-cid-gpqiybiv></circle><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" data-astro-cid-gpqiybiv></path></svg>`} ${item.icon === "search" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" class="w-[18px] h-[18px]" data-astro-cid-gpqiybiv><circle cx="11" cy="11" r="8" data-astro-cid-gpqiybiv></circle><path d="M21 21l-4.35-4.35" data-astro-cid-gpqiybiv></path></svg>`} ${item.icon === "settings" && renderTemplate`<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" class="w-[18px] h-[18px]" data-astro-cid-gpqiybiv><circle cx="12" cy="12" r="3" data-astro-cid-gpqiybiv></circle><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" data-astro-cid-gpqiybiv></path></svg>`} </span> <span class="sb-label truncate" data-astro-cid-gpqiybiv>${item.label}</span> <span class="sb-tooltip" data-astro-cid-gpqiybiv>${item.label}</span> </a>`), user.name.charAt(0).toUpperCase(), user.name, user.email, user.name.charAt(0).toUpperCase(), renderSlot($$result, $$slots["default"]), user.name, user.email);
}, "C:/Sheet Metal Calculator/src/layouts/WorkspaceLayout.astro", void 0);

export { $$WorkspaceLayout as $ };
