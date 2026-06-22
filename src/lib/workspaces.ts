export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export interface Workspace {
  id: string;
  name: string;
  shortName: string;
  basePath: string;
  navItems: NavItem[];
}

// RFQ Tracker (core workspace — always present)
const rfqWorkspace: Workspace = {
  id: 'rfq-tracker',
  name: 'RFQ Tracker',
  shortName: 'RFQ',
  basePath: '/workspace',
  navItems: [
    { label: 'Dashboard', href: '/workspace', icon: 'dashboard' },
    { label: 'Projects', href: '/workspace/projects', icon: 'projects' },
    { label: 'RFQs', href: '/workspace/rfqs', icon: 'rfqs' },
    { label: 'Calculations', href: '/workspace/calculations', icon: 'calculations' },
    { label: 'Customers', href: '/workspace/customers', icon: 'customers' },
    { label: 'Search', href: '/workspace/search', icon: 'search' },
    { label: 'Settings', href: '/workspace/settings', icon: 'settings' },
  ],
};

// FTG workspace (delete this import + array entry to remove FTG)
import { ftgWorkspace } from '../ftg/workspace';

export const workspaces: Workspace[] = [rfqWorkspace, ftgWorkspace];

export function getActiveWorkspace(pathname: string): Workspace {
  if (pathname.startsWith('/workspace/ftg')) return workspaces[1];
  return workspaces[0];
}
