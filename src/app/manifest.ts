import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    background_color: "#F7F9F8",
    description: "Clear operational next steps for patients and caregivers.",
    display: "standalone",
    icons: [
      { sizes: "192x192", src: "/icons/ayati-192.png", type: "image/png" },
      { sizes: "512x512", src: "/icons/ayati-512.png", type: "image/png" },
      { purpose: "maskable", sizes: "512x512", src: "/icons/ayati-maskable-512.png", type: "image/png" }
    ],
    id: "/",
    lang: "en-AE",
    name: "AYATI Healthcare Confidence Layer",
    orientation: "portrait-primary",
    scope: "/",
    short_name: "AYATI",
    shortcuts: [
      {
        name: "Track my care",
        short_name: "My care",
        url: "/patient/track"
      },
      {
        name: "Caregiver mode",
        short_name: "Family",
        url: "/caregiver"
      }
    ],
    start_url: "/",
    theme_color: "#0E615D"
  };
}
