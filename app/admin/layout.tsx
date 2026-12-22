import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./admin.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

// Never prerendered or cached: every page depends on the session.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Administration Shabespresso", template: "%s · Administration" },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
