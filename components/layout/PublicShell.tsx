import type { ReactNode } from "react";

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="cos-public">
      <header className="cos-header">
        <a href="/" className="cos-brand">
          Coalition OS
        </a>
        <nav className="cos-header__nav" aria-label="Account">
          <a href="/login" className="cos-btn cos-btn--primary">
            Sign in
          </a>
        </nav>
      </header>
      {children}
    </div>
  );
}
