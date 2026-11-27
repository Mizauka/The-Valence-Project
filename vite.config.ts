import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/The-Valence-Project/' : '/',
  server: {
    host: true,
    port: 5175,
    allowedHosts: true,
    watch: {
      ignored: ['**/flutter_app/**', '**/.shots/**', '**/tools/**'],
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    dedupe: ['vue'],
  },
  optimizeDeps: {
    exclude: ['@valance-ui/vue'],
  },
  build: {
    chunkSizeWarningLimit: 500,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/vue')) {
            return 'vendor-vue'
          }
          if (id.includes('src/data/journalDrugs.json')) {
            return 'data-journal'
          }
        },
      },
    },
  },
  plugins: [
    ...(mode !== 'production' ? [vueDevTools()] : []),
    vue(),
  ],
}))
