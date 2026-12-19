import { createApp } from 'vue'
import '@mizauka/valance-ui-vue/style.css'
import ValanceUI, { configureThemeMode } from '@mizauka/valance-ui-vue'
import './styles/showcase.css'
import App from './App.vue'

configureThemeMode({
  themeStorageKey: 'valence-site-theme',
  accentStorageKey: 'valence-site-accent',
  paletteStorageKey: 'valence-site-palette',
  monetSeedStorageKey: 'valence-site-monet-seed',
  monetHarmonyStorageKey: 'valence-site-monet-harmony',
  surfaceModeStorageKey: 'valence-site-surface',
  defaultTheme: 'system',
  defaultPalette: 'warm-orange',
  defaultSurfaceMode: 'monet',
  syncMetaThemeColor: true,
})

// Clean up legacy PWA Service Worker registrations from the retired Vue app.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .catch(() => {})
}

createApp(App).use(ValanceUI).mount('#app')
