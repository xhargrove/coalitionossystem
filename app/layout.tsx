import type { ReactNode } from "react";

export const metadata = {
  title: "Coalition OS",
  description: "Command center for Coalition operations"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "Inter, system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
