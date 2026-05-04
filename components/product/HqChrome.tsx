import type { ReactNode } from "react";
import Link from "next/link";
import { NavRail } from "@/components/product/NavRail";
import { SignOutButton } from "@/components/product/SignOutButton";
import type { ProductNavItem } from "@/lib/product/types";

type Props = {
  navItems: ProductNavItem[];
  /** e.g. finance_admin — role label for honesty */
  roleLabel: string;
  children: ReactNode;
};

export function HqChrome({ navItems, roleLabel, children }: Props) {
  return (
    <div className="cos-product-shell cos-product-shell--hq">
      <header className="cos-product-topbar">
        <div className="cos-product-topbar__left">
          <Link href="/hq" className="cos-product-eyebrow">
            HQ
          </Link>
          <Link href="/" className="cos-brand">
            Coalition OS
          </Link>
        </div>
        <div className="cos-product-topbar__right">
          <span className="cos-dashboard__meta">{roleLabel}</span>
          <Link href="/chapter" className="cos-link cos-product-topbar__link">
            Chapter workspace
          </Link>
          <SignOutButton />
        </div>
      </header>
      <div className="cos-product-body">
        <aside className="cos-product-aside">
          <NavRail items={navItems} ariaLabel="HQ sections" />
        </aside>
        <div className="cos-product-content">{children}</div>
      </div>
    </div>
  );
}
