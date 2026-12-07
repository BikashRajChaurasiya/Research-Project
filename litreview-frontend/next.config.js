// ESLint forbids require in app code; Next.js loads this config as CommonJS.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('node:path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['192.168.1.88', 'http://192.168.1.88:3004', 'localhost:3004'],
  outputFileTracingRoot: path.join(__dirname, '..'),
};

module.exports = nextConfig;
