import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  allowedDevOrigins: ['192.168.1.88', 'http://192.168.1.88:3004', 'localhost:3004'],
};

export default nextConfig;