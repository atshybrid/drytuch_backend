import { T } from '../../ui/pos-primitives';
import { BILLER_SCROLL_BOTTOM_PAD } from '../biller-nav/biller-nav-theme';

/** Re-export for BottomNav styles */
export { T };

/** White handoff tab bar + raised centre FAB — keep scroll/sticky footers above the dock. */
export const BOTTOM_NAV_SCROLL_PAD = BILLER_SCROLL_BOTTOM_PAD;

/** Absolute footers (e.g. Review & send) sit above tab bar + safe area. */
export function footerAboveTabBar(safeBottom: number): number {
  return safeBottom + BOTTOM_NAV_SCROLL_PAD;
}

export const NAV_CENTER_KEY = '__nav_center__';
