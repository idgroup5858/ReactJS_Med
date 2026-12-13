import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** Backend (C:\BACKEND APPS\NestJS_Med, 3000): API va Socket.IO. Tayyor ilovani backend o'zi beradi (UI_DIST). */
const BACKEND = 'http://localhost:3000'

// 5173 — NYFF/PARFUM1688, 5174 — HR, 5175 — Language, 5177 — Med
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5177,
    proxy: {
      '/api': { target: BACKEND, changeOrigin: true },
      '/socket.io': { target: BACKEND, ws: true, changeOrigin: true },
    },
  },
  preview: { port: 5177 },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
})
