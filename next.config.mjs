/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  experimental: {
    serverComponentsExternalPackages: ["bcryptjs", "@prisma/client", "ioredis"],
  },
};

export default nextConfig;
