import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useDb } from './stores/db'
import './style.css'

const app = createApp(App)
app.use(createPinia())
const db = useDb()
db.precargar()
// En modo servidor se recupera la sesión antes de mostrar la app
db.iniciar().finally(() => {
  app.use(router)
  app.mount('#app')
})
