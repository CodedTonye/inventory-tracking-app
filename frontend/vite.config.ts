import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Emits /sw-precache.json with all hashed JS/CSS build assets AND stamps dist/sw.js
 * with a unique build version so installed phones auto-update and purge old caches on every deploy.
 */
function swPrecacheManifest(): Plugin {
  const buildVersion = Date.now().toString(36);
  return {
    name: 'sw-precache-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle)
        .filter((file) => /\.(js|css|woff2?|png|jpg|jpeg|svg|webp)$/i.test(file))
        .map((file) => `/${file.replace(/^\/+/, '')}`);
      this.emitFile({
        type: 'asset',
        fileName: 'sw-precache.json',
        source: JSON.stringify(assets, null, 2),
      });
    },
    closeBundle() {
      const swPath = path.resolve(__dirname, 'dist', 'sw.js');
      if (fs.existsSync(swPath)) {
        const content = fs.readFileSync(swPath, 'utf8');
        fs.writeFileSync(swPath, content.replace('__BUILD_VERSION__', buildVersion), 'utf8');
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), swPrecacheManifest()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-icons': ['lucide-react'],
          'vendor-pdf': ['jspdf', 'jspdf-autotable'],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/actuator': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
});
