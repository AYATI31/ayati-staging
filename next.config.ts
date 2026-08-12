import type { NextConfig } from "next";

const configuredDevOrigins = (
  process.env.AYATI_DEV_ORIGIN_HOSTS ?? process.env.AYATI_DEV_ORIGIN_HOST ?? ""
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ["localhost", "127.0.0.1", ...configuredDevOrigins],
  experimental: {
    instantInsights: {
      validationLevel: "warning"
    }
  },
  poweredByHeader: false,
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
    ];
    const noStoreHeaders = [
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
      { key: "Pragma", value: "no-cache" },
      ...securityHeaders
    ];

    return [
      { headers: securityHeaders, source: "/:path*" },
      { headers: noStoreHeaders, source: "/api/:path*" },
      { headers: noStoreHeaders, source: "/patient/inquiry/:path*" },
      { headers: noStoreHeaders, source: "/caregiver/:path*" },
      { headers: noStoreHeaders, source: "/clinic-admin/:path*" },
      { headers: noStoreHeaders, source: "/ayati-admin/:path*" }
    ];
  }
};

export default nextConfig;
