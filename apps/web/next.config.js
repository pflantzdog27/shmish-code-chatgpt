/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@shmish/ui', '@shmish/core', '@shmish/providers', '@shmish/indexer'],
  experimental: {
    appDir: true,
  },
  env: {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
  },
}

module.exports = nextConfig