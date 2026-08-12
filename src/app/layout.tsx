import type { Metadata, Viewport } from "next";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { SupabaseBrowserClientInitializer } from "@/components/SupabaseBrowserClientInitializer";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://ayati.example"),
  title: {
    default: "AYATI Healthcare Confidence Layer",
    template: "%s | AYATI"
  },
  description:
    "AYATI helps UAE patients, caregivers, and clinics coordinate healthcare confidence with clear next steps.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AYATI"
  },
  icons: {
    apple: "/icons/ayati-192.png"
  },
  openGraph: {
    title: "AYATI Healthcare Confidence Layer",
    description:
      "A healthcare confidence layer for patient journeys, caregiver coordination, and clinic operations."
  }
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#0E615D",
  viewportFit: "cover",
  width: "device-width"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <SupabaseBrowserClientInitializer />
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
