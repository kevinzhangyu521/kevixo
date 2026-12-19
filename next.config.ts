import type { NextConfig } from "next";
import { getSharePrivacyHeaders } from "./lib/analytics-privacy";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/share/:path*",
        headers: Object.entries(getSharePrivacyHeaders()).map(([key, value]) => ({ key, value })),
      },
      {source:"/pilot/:path*", headers:[{key:"Referrer-Policy",value:"no-referrer"},{key:"X-Robots-Tag",value:"noindex, nofollow"}]},
    ];
  },
};

export default nextConfig;
