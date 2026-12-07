import type { NextConfig } from "next";
import { getSharePrivacyHeaders } from "./lib/analytics-privacy";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/share/:path*",
        headers: Object.entries(getSharePrivacyHeaders()).map(([key, value]) => ({ key, value })),
      },
    ];
  },
};

export default nextConfig;
