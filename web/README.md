# Blog v2 Web

Blog v2 的 Vue 3 前端，使用 Vite、Vue Router、Pinia 和 Vitest。完整的后端、MySQL 与生产部署说明见项目根目录 README.md。

## 命令

~~~bash
npm ci
npm run dev
npm test -- --run
npm run build
~~~

- npm run dev：启动 http://localhost:5173。开发服务器把 /api 和 /uploads 代理到 http://127.0.0.1:8090，因此请先在 server 目录运行 go run .。
- npm test -- --run：运行全部 Vitest 测试；可在末尾追加测试文件路径进行 focused 验证。
- npm run build：prebuild 会先以有限重试清理且只清理 ../server/public，再把生产构建输出到该目录；../server/uploads 永远不在清理范围内。产物由 Go 服务统一托管，生产环境不运行 Vite 开发服务器。
- npm run preview：只用于本地检查静态构建，不替代后端 API 或正式部署。
