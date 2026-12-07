/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { existsSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { injectCloudflareAnalytics } from '../../src/lib/analytics.mjs'

// base './' — GitHub Pages のサブパスでも VPS でもローカルでも動く相対パス構成
export default defineConfig({
  base: './',
  define: {
    'import.meta.env.OTOMADO_LOCAL_MODEL': JSON.stringify(existsSync(new URL('./public/model/yamnet/model.json', import.meta.url)) ? '1' : '0'),
    'import.meta.env.OTOMADO_LOCAL_CLASS_MAP': JSON.stringify(existsSync(new URL('./public/model/yamnet/yamnet_class_map.csv', import.meta.url)) ? '1' : '0'),
  },
  plugins: [
    react(),
    {
      name: 'deaf-navi-cloudflare-web-analytics',
      transformIndexHtml: (html) => injectCloudflareAnalytics(html),
    },
  ],
  build: {
    outDir: '../../docs/otomado',
    emptyOutDir: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    globals: true,
    css: false,
  },
})
