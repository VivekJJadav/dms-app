import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DMS Orbit",
  description: "Futuristic document operations with versioning, branching, approvals, and RBAC",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body suppressHydrationWarning className="antialiased">
        {children}
      </body>
    </html>
  );
}
