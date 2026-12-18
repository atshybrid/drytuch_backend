import type { LucideIcon } from 'lucide-react';

export type MfgWebNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  /** When set, any path under this prefix highlights the item (avoids duplicate parent/child active states). */
  sectionPrefix?: string;
  anyPerm?: string[];
  /** Hidden when user is on a child-company desk (non-primary legal entity). */
  plantOnly?: boolean;
  /** Shown only on child-company desk (locked non-primary legal entity). */
  childDeskOnly?: boolean;
  /** Hidden on child-company desk (HQ / plant menus). */
  hqOnly?: boolean;
};

export type MfgWebNavGroup = {
  title: string;
  items: MfgWebNavItem[];
  /** Entire group hidden for child-company desks (distribution-only entities). */
  plantOnly?: boolean;
  /** Group only for HQ / plant login (hidden on child GST desk). */
  hqOnly?: boolean;
  /** Group only for locked child-company desk. */
  childDeskOnly?: boolean;
};

/** Resolved navigation scope — primary HQ plant vs child company trade desk. */
export type MfgNavScope = {
  childCompanyDesk: boolean;
  legalEntityName?: string;
};

export type MobileNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  anyPerm?: string[];
  exact?: boolean;
};

export type MobileModuleItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  anyPerm?: string[];
  description?: string;
};
