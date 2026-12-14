import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // No linter is installed yet, so don't let a missing linter block the build.
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
};

export default nextConfig;
