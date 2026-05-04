"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isProductNavActive } from "@/lib/product/navActive";
import type { ProductNavItem } from "@/lib/product/types";

export function NavRail({ items, ariaLabel }: { items: ProductNavItem[]; ariaLabel: string }) {
  const pathname = usePathname() ?? "";

  return (
    <nav className="cos-side-nav" aria-label={ariaLabel}>
      <ul className="cos-side-nav__list">
        {items.map((item) => {
          const active = isProductNavActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`cos-side-nav__link${active ? " cos-side-nav__link--active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 ? (
                  <span className="cos-badge cos-badge--warn">{item.badge}</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
