import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/The-Valence-Project/' : '/',
  server: {
    host: true,
    port: 5175,
    allowedHosts: true,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    dedupe: ['vue'],
  },
  optimizeDeps: {
    exclude: ['@mizauka/valance-ui-vue'],
  },
  build: {
    chunkSizeWarningLimit: 600,
  },
  plugins: [vue()],
}))
