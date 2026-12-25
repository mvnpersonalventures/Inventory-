import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BottomNav } from "@/components/layout/BottomNav";
import { AppRuntime } from "@/components/pwa/AppRuntime";
import { Toaster } from "@/components/ui/Toast";

export const metadata: Metadata = {
  title: { default: "Whole Home", template: "%s · Whole Home" },
  description: "Your whole home in one place: rooms, appliances, upkeep, projects and inventory.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Whole Home" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f5f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1513" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <AppRuntime />
        <main className="mx-auto w-full max-w-2xl px-4 pt-5 pb-28">{children}</main>
        <Toaster />
        <BottomNav />
      </body>
    </html>
  );
}
