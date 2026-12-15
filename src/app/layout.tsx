import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { RegisterServiceWorker } from "@/components/pwa/register-service-worker";
import { Splash } from "@/components/splash/splash";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Xenon",
    template: "%s · Xenon",
  },
  description: "Xenon Institute — attendance, payments and payroll.",
  manifest: "/manifest.webmanifest",
  applicationName: "Xenon",
  appleWebApp: {
    capable: true,
    title: "Xenon",
    statusBarStyle: "default",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#7c3aed",
  // The terminal is a fixed-size Android device; stop accidental pinch-zoom
  // from shifting the scan/pay targets mid-tap.
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Chrome 108+ lays the keyboard OVER the page by default, hiding the lower fields of a
  // bottom pop-up. Ask it to shrink the page instead, as the old terminals already do.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {/* Rendered before anything else and taken down the moment the page
            has loaded, so it covers the startup gap without ever adding to it.
            It carries its own dismissal — a React component would need the
            bundle that a broken start is missing. */}
        <Splash />
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
