import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ?? "https://veri-ward.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "VeriWard | Healthcare Clinic & Vendor Compliance Platform",
    template: "%s | VeriWard",
  },
  description:
    "Continuous vendor risk assessment, automated BAA tracking, and cryptographically verified audit trails across multi-tenant healthcare networks.",
  applicationName: "VeriWard",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/logo.png", type: "image/png" },
    ],
    shortcut: "/favicon.svg",
    apple: "/logo.png",
  },
  openGraph: {
    type: "website",
    siteName: "VeriWard",
    title: "VeriWard | Healthcare Clinic & Vendor Compliance Platform",
    description:
      "Continuous vendor risk assessment, automated BAA tracking, and cryptographically verified audit trails across multi-tenant healthcare networks.",
    url: APP_URL,
    images: [
      {
        url: "/logo.png",
        width: 512,
        height: 512,
        alt: "VeriWard Healthcare Compliance Shield",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "VeriWard | Healthcare Clinic & Vendor Compliance Platform",
    description:
      "Continuous vendor risk assessment, automated BAA tracking, and cryptographically verified audit trails across multi-tenant healthcare networks.",
    images: ["/logo.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1220",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
