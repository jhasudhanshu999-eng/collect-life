import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration for React + ESM Web Worker (Transformers.js WebGPU) on static S3 + CloudFront.
export default defineConfig({
  plugins: [react()],
  worker: {
    format: 'es',
  },
  build: {
    target: 'esnext',
  },
});
