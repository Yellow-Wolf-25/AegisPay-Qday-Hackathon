import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  allowedDevOrigins: ["192.168.31.45", "100.77.33.37", "localhost", "127.0.0.1"],
  outputFileTracingRoot: path.join(__dirname),
  async rewrites() {
    if (process.env.NEXT_PUBLIC_ENGINE_URL) {
      return [];
    }
    const backend = process.env.ENGINE_INTERNAL_URL || "http://127.0.0.1:8402";
    return [
      {
        source: "/api/:path*",
        destination: `${backend}/api/:path*`,
      },
      {
        source: "/health",
        destination: `${backend}/health`,
      },
    ];
  },
};

export default nextConfig;
