import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Emits /sw-precache.json containing all hashed JS/CSS build assets so the PWA Service Worker caches them offline. */
function swPrecacheManifest(): Plugin {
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
