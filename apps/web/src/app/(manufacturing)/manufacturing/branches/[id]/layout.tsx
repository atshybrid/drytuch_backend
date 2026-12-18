import { BranchShell } from '@/features/manufacturing/branches/branch-shell';

export default function BranchDetailLayout({ children }: { children: React.ReactNode }) {
  return <BranchShell>{children}</BranchShell>;
}
