import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Dev: /api → FastAPI (mặc định localhost:8000). Đổi bằng biến môi trường API_TARGET.
// Build: FastAPI phục vụ luôn thư mục dist/ nên web và API chung một origin.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      '/api': { target: process.env.API_TARGET ?? 'http://127.0.0.1:8000', changeOrigin: true },
    },
  },
})
