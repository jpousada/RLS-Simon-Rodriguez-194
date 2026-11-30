import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// base './' permite abrir la app compilada desde cualquier carpeta o hosting estático
export default defineConfig({
  plugins: [vue()],
  base: './',
})
