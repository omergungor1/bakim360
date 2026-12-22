/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.BAKIM_TEST === "1" ? ".next/browser" : ".next",
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

