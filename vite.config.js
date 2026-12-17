import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
function manualChunks(id) {
  if (!id.includes('node_modules')) return undefined;
  if (/[\\/]node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|decimal\.js-light|es-toolkit|eventemitter3|internmap)[\\/]/.test(id)) return 'charts';
  if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@tanstack|react-redux|@reduxjs|redux|immer|reselect|use-sync-external-store|axios|react-hot-toast|goober)[\\/]/.test(id)) return 'vendor';
  return undefined;
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Keep the active mapped drive when Windows exposes more than one letter for this share.
    preserveSymlinks: true,
    alias: { '@erp': path.resolve(root, 'src/erp') },
    dedupe: ['react', 'react-dom', 'react-router-dom', 'react-redux', '@reduxjs/toolkit', '@tanstack/react-query'],
  },
  server: {
    port: 5174,
    host: true,
    fs: { allow: [root] },
    watch: { usePolling: true, interval: 1000 },
  },
  build: {
    rollupOptions: { output: { manualChunks } },
  },
});
