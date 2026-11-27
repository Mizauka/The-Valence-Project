import { createApp } from 'vue'
import { configureLocale } from '@valance-ui/vue'
import '@valance-ui/vue/style.css'
import '@valance-ui/vue/workbench.css'
import './styles/tokens.css'
import App from './App.vue'

configureLocale({})

createApp(App).mount('#app')
