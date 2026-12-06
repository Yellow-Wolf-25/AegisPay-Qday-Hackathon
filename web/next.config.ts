import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  allowedDevOrigins: ["192.168.31.45", "100.77.33.37", "localhost", "127.0.0.1"],
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
