import type { Metadata } from 'next';
import WorkspaceAdminChrome from './workspace-admin-chrome';

/** Admin portal — keep out of Google (login page was ranking as a sitelink). */
export const metadata: Metadata = {
  title: 'Property admin',
  robots: { index: false, follow: false, nocache: true },
};

export default function WorkspaceAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <WorkspaceAdminChrome>{children}</WorkspaceAdminChrome>;
}
