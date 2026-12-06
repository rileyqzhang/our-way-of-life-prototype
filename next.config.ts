import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  compiler: { styledComponents: true },
  experimental: { viewTransition: true },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [{ protocol: "https", hostname: "cdn.sanity.io" }],
  },
  async redirects() {
    return [
      {
        source: "/:lang(en|es|zh)/contact",
        destination: "/:lang/research",
        statusCode: 301,
      },
    ];
  },
};

export default nextConfig;
