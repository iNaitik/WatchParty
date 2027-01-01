import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'WATCHPARTY_')
  const proxy = {
    '/api': {
      target: env.WATCHPARTY_BACKEND_URL || 'http://127.0.0.1:8000',
      changeOrigin: true,
      ws: true,
      rewrite: (path) => path.slice(4),
    },
  }
  return {
    plugins: [react()],
    server: { port: 5173, strictPort: true, proxy },
    preview: { port: 5173, strictPort: true, proxy },
  }
})
