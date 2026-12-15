import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/food/recipe/:id", destination: "/food/recipe" }];
  },
  async redirects() {
    return [
      { source: "/journal", destination: "/journal/notes", permanent: true },
      { source: "/finance", destination: "/finance/dashboard", permanent: true },
      { source: "/personal", destination: "/personal/details", permanent: true },
      { source: "/profile", destination: "/personal/details", permanent: true },
      { source: "/profile/:page", destination: "/personal/:page", permanent: true },
    ];
  },
};

export default nextConfig;
