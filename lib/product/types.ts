/** Navigation entry for product chrome (HQ / chapter / DJ). */
export type ProductNavItem = {
  href: string;
  label: string;
  /** Optional count badge (e.g. queue depth). */
  badge?: number;
};
