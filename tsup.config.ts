import { defineConfig } from 'tsup';

export default defineConfig([
  // ESM and CJS for Node/bundlers
  {
    entry: ['src/index.ts'],
    format: ['esm', 'cjs'],
    dts: true,
    clean: true,
    minify: true,
    sourcemap: true,
    target: 'es2020',
    outExtension({ format }) {
      if (format === 'cjs') return { js: '.cjs' };
      return { js: '.js' };
    },
  },
  // IIFE for browser - explicitly set platform
  {
    entry: ['src/index.ts'],
    format: ['iife'],
    globalName: 'NAnalytics',
    platform: 'browser',
    minify: true,
    sourcemap: true,
    target: 'es2020',
    outExtension() {
      return { js: '.global.js' };
    },
    esbuildOptions(options) {
      // Ensure we don't pull in Node crypto
      options.define = {
        ...options.define,
        'global': 'globalThis',
      };
    },
  },
]);
