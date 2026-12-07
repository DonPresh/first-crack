import type { NextConfig } from "next";

// Static export: the whole site is one client page with no server code,
// so `next build` writes plain files to out/ that any static host can serve.
const nextConfig: NextConfig = {
  output: "export",
};

export default nextConfig;
