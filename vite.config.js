import { defineConfig } from 'vite';

// `base: './'` lets the built game run from any sub-folder (GitHub Pages, school server, USB key…).
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900, // three.js alone is ~700 kB before gzip
  },
});
