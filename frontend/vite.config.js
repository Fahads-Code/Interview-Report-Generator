import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Local backend use karna ho to VITE_DEV_PROXY_TARGET=http://localhost:3000 set karein
const proxyTarget = process.env.VITE_DEV_PROXY_TARGET || 'https://jobpilot-backend-zeta.vercel.app';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: proxyTarget,
        changeOrigin: true,
        secure: false,
      }
    }
  }
})