import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({mode})=>({
  base: mode==='pages'?'/rbx-custom-prints/':'/',
  plugins: [react(), tailwindcss()],
  server: {proxy: {'/api': 'http://localhost:8787'}}
}))
