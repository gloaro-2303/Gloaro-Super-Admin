import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const root = path.dirname(fileURLToPath(import.meta.url));
// Support temporary Windows drive mappings.
const realRoot = fs.realpathSync(root);
const setupSource = fs.readFileSync(fs.realpathSync(path.join(root, 'vitest.setup.js')), 'utf8');

function mappedDriveSetupPlugin() {
  return {
    name: 'mapped-drive-vitest-setup',
    enforce: 'pre',
    load(id) {
      if (id.replace(/\\/g, '/').endsWith('/vitest.setup.js')) return setupSource;
      return null;
    },
  };
}

export default defineConfig({
  resolve: {
    preserveSymlinks: true,
  },
  server: {
    fs: {
      strict: true,
      allow: [root, realRoot],
    },
  },
  plugins: [mappedDriveSetupPlugin(), react()],
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost:5174' } },
    setupFiles: ['./vitest.setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    restoreMocks: true,
    testTimeout: 15000,
    // Forks on this share sit for many minutes before collecting tests.
    pool: 'threads',
  },
});
