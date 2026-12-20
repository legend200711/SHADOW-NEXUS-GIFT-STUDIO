// Builds the 3D studio into ../client/app (served by the studio server at /).
//   npm run build   (from studio3d/)    — the built files are committed, so tablets don't need to build.
//   npm run dev     — hot-reload dev server on :5173 that proxies /api to a running studio on :4180.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
export default defineConfig({
  root,
  base: '/app/',
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@shared\/(.*)$/, replacement: path.resolve(root, '../shared/$1') },
      { find: /^\/shared\/(.*)$/, replacement: path.resolve(root, '../shared/$1') }, // used inside the reused 2D export encoders
      { find: /^@classic\/(.*)$/, replacement: path.resolve(root, '../client/$1') },
    ],
  },
  server: { fs: { allow: [path.resolve(root, '..')] }, proxy: { '/api': 'http://localhost:4180', '/assets': 'http://localhost:4180', '/img': 'http://localhost:4180', '/art': 'http://localhost:4180' } },
  build: {
    outDir: path.resolve(root, '../client/app'), emptyOutDir: true, chunkSizeWarningLimit: 1600, sourcemap: false,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : id.includes('node_modules') ? 'vendor' : undefined) } },
  },
});
