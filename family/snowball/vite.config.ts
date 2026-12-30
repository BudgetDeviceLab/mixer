import path from 'node:path';
import { defineConfig } from 'vite';

const client = path.resolve(import.meta.dirname, 'client');

export default defineConfig({
  root: client,
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    // Three.js alone is larger than the default warning threshold.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: { player: path.join(client, 'index.html'), host: path.join(client, 'host.html') },
    },
  },
});
