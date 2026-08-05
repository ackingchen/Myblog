import { defineConfig, mergeConfig } from 'vite'
import baseConfig from '../vite.config.js'

const backend = 'http://127.0.0.1:18090'

export default mergeConfig(baseConfig, defineConfig({
  cacheDir: process.env.VITE_E2E_CACHE_DIR || 'node_modules/.vite-e2e',
  optimizeDeps: {
    include: [
      'markdown-it',
      'highlight.js/lib/core',
      'highlight.js/lib/languages/bash',
      'highlight.js/lib/languages/css',
      'highlight.js/lib/languages/dockerfile',
      'highlight.js/lib/languages/go',
      'highlight.js/lib/languages/javascript',
      'highlight.js/lib/languages/json',
      'highlight.js/lib/languages/markdown',
      'highlight.js/lib/languages/python',
      'highlight.js/lib/languages/sql',
      'highlight.js/lib/languages/typescript',
      'highlight.js/lib/languages/xml',
      'highlight.js/lib/languages/yaml',
    ],
  },
  server: {
    host: '127.0.0.1',
    port: 15173,
    strictPort: true,
    proxy: {
      '/api': { target: backend, changeOrigin: true },
      '/uploads': { target: backend, changeOrigin: true },
    },
  },
}))
