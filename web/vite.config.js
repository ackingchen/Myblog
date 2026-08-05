import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: {
      // 开发时把接口和上传文件都转发到 Go，前端不用关心跨域
      '/api': { target: 'http://127.0.0.1:8090', changeOrigin: true },
      '/uploads': { target: 'http://127.0.0.1:8090', changeOrigin: true },
    },
  },
  build: {
    // 构建产物直接丢进 Go 的 public 目录，一个二进制就能上线
    outDir: '../server/public',
    emptyOutDir: true,
  },
})
