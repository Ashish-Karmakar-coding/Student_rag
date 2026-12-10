/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Silence TypeScript and ESLint errors during `next build` on Vercel.
  // Type-safety is enforced locally via `pnpm type-check`.
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
        pathname: "/**",
      },
    ],
  },

  pageExtensions: ["ts", "tsx", "js", "jsx"],

  // tsconfig paths point @study-tutor/shared at its TS source, which uses
  // ESM-style "./x.js" imports; let webpack resolve those to the .ts files.
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};

export default nextConfig;
