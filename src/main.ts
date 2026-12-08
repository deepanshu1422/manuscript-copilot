import { createApp } from 'vue'
import './styles.css'
import App from './App.vue'
import { hydrateFromApi } from './data'

hydrateFromApi()
  .catch((e) => console.warn('Live API unavailable, using bundled fixtures', e))
  .finally(() => createApp(App).mount('#app'))
