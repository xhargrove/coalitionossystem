"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavRail } from "@/components/product/NavRail";
import { SignOutButton } from "@/components/product/SignOutButton";
import { isProductNavActive } from "@/lib/product/navActive";
import type { ChapterStatus } from "@/lib/domain/status";
import type { ProductNavItem } from "@/lib/product/types";

type Props = {
  chapterName: string;
  chapterId: string;
  chapterStatus: ChapterStatus;
  operatorNav: ProductNavItem[];
  djNav: ProductNavItem[];
  /** True when user has at least one DJ chapter membership. */
  hasDjWorkspace: boolean;
  roleLabel: string;
  children: React.ReactNode;
};

export function ChapterChrome({
  chapterName,
  chapterId,
  chapterStatus,
  operatorNav,
  djNav,
  hasDjWorkspace,
  roleLabel,
  children
}: Props) {
  const pathname = usePathname() ?? "";
  const djMode = pathname.startsWith("/chapter/dj");
  const q = `?chapterId=${encodeURIComponent(chapterId)}`;

  return (
    <div className="cos-product-shell cos-product-shell--chapter">
      <header className="cos-product-topbar">
        <div className="cos-product-topbar__left">
          <span className="cos-product-eyebrow">Chapter</span>
          <Link href="/chapter" className="cos-brand">
            {chapterName}
          </Link>
          <span
            className={`cos-status-chip${
              chapterStatus === "active"
                ? " cos-status-chip--ok"
                : chapterStatus === "archived"
                  ? " cos-status-chip--muted"
                  : " cos-status-chip--warn"
            }`}
          >
            {chapterStatus}
          </span>
        </div>
        <div className="cos-product-topbar__right">
          <span className="cos-dashboard__meta">{roleLabel}</span>
          <Link href="/hq" className="cos-link cos-product-topbar__link">
            HQ
          </Link>
          <SignOutButton />
        </div>
      </header>

      {djMode ? (
        <div className="cos-product-subbar">
          <div className="cos-product-subbar__title">
            <strong>DJ workspace</strong>
            <span className="cos-muted-inline">Scoped to this chapter · visibility rules unchanged</span>
          </div>
          <ul className="cos-tab-nav">
            {djNav.map((item) => {
              const active = isProductNavActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`cos-tab-nav__link${active ? " cos-tab-nav__link--active" : ""}`}
                    aria-current={active ? "page" : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            {hasDjWorkspace ? (
              <li>
                <Link href={`/chapter${q}`} className="cos-tab-nav__link cos-tab-nav__link--quiet">
                  ← Operator home
                </Link>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      <div className="cos-product-body">
        <aside className="cos-product-aside">
          <NavRail items={operatorNav} ariaLabel="Chapter sections" />
        </aside>
        <div className="cos-product-content">{children}</div>
      </div>
    </div>
  );
}
