import type { Workspace } from '../lib/workspaces';

export const ftgWorkspace: Workspace = {
  id: 'ftg-dev-portal',
  name: 'FTG Development Portal',
  shortName: 'FTG',
  basePath: '/workspace/ftg',
  navItems: [
    { label: 'Dashboard', href: '/workspace/ftg', icon: 'dashboard' },
    { label: 'Projects', href: '/workspace/ftg/projects', icon: 'projects' },
    { label: 'FTGs', href: '/workspace/ftg/ftgs', icon: 'rfqs' },
    { label: 'Documents', href: '/workspace/ftg/documents', icon: 'calculations' },
    { label: 'Settings', href: '/workspace/settings', icon: 'settings' },
  ],
};
