# Blog v2

Blog v2 是一个 Vue 3 + Go + MySQL 8 的个人博客，包含公开站点、文章阅读与互动、媒体管理和完整后台。开发时由 Vite 提供前端热更新；生产构建写入 server/public，并由同一个 Go 服务托管页面、API 和上传文件。

## 环境要求

- Go 1.24
- Node.js 20.19+ 或 22.12+
- MySQL 8
- npm（使用 web/package-lock.json 安装锁定依赖）
- pnpm（仅用于同级 `api-enhanced-main` 网易云 API）

默认端口如下：

| 服务 | 默认地址 |
| --- | --- |
| Go API 与生产站点 | http://localhost:8090 |
| Vite 开发服务器 | http://localhost:5173 |
| 网易云 API 代理 | http://localhost:3001 |
| MySQL | 127.0.0.1:3306 |

## 本地开发

1. 启动公开歌单所需的网易云 API。首次运行需要安装它自己的依赖。

~~~powershell
cd ..\api-enhanced-main
corepack pnpm install
$env:PORT = '3001'
pnpm start
~~~

这项服务默认不需要登录或 Cookie。不要在前端写入 `NETEASE_COOKIE`，也不要启用解灰配置；公开歌单中受版权、会员或上游限制的歌曲会在播放器中显示为无法播放。

登录后台的“音乐中心”后，可以粘贴任意网易云歌单链接或输入歌单 ID 来切换首页歌单。选择会保存在数据库中并立即刷新播放器；`NCM_PLAYLIST_ID` 只作为尚未保存后台选择时的启动回退值。

如需让自己的后台会话播放已拥有权益的曲目，登录本站后台后打开“音乐”页面，使用“绑定网易云”生成的二维码在网易云音乐 App 中扫描并确认。Cookie 只会以 `JWT_SECRET` 加密后保存在 `NCM_SESSION_FILE`，不会发送到浏览器；仅携带本站管理员令牌的播放请求会使用该会话，匿名访客不会继承会员权益。

2. 创建后端环境文件。配置加载时真实环境变量优先于 server/.env。

~~~powershell
cd server
Copy-Item .env.example .env
~~~

macOS/Linux 可使用 cp .env.example .env。按本机 MySQL 修改 DB_USER、DB_PASS 和 DB_NAME；不要把 server/.env 提交到版本库。

3. 从 server 目录启动 Go 服务。

~~~bash
go run .
~~~

首次启动会执行 CREATE DATABASE IF NOT EXISTS、GORM AutoMigrate、全文索引初始化和种子数据写入。因此 MySQL 账号需要对目标实例拥有建库、建表、迁移、索引和读写权限。默认数据库名是 buchuo_blog。

4. 在另一个终端启动前端。

~~~bash
cd web
npm ci
npm run dev
~~~

Vite 默认监听 5173，并把 /api 与 /uploads 代理到 http://127.0.0.1:8090。浏览器开发入口是 http://localhost:5173。

## 环境变量

server/.env.example 提供了所有配置项；生产环境也可以由运行平台直接注入。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| PORT | 8090 | Go HTTP 监听端口 |
| DB_HOST | 127.0.0.1 | MySQL 主机 |
| DB_PORT | 3306 | MySQL 端口 |
| DB_USER | root | MySQL 用户 |
| DB_PASS | 空 | MySQL 密码 |
| DB_NAME | buchuo_blog | 自动创建并迁移的数据库 |
| JWT_SECRET | 每次启动随机生成 | JWT 签名密钥；生产必须固定为强随机值 |
| CORS_ORIGINS | localhost:5173 与 127.0.0.1:5173 | 逗号分隔的精确浏览器 Origin |
| UPLOAD_DIR | ./uploads | 上传文件目录 |
| NCM_API_BASE_URL | http://127.0.0.1:3001 | 本机网易云 API 服务地址，只由 Go 服务访问 |
| NCM_PLAYLIST_ID | 18144070114 | 首页公开歌单的启动回退 ID；后台保存的选择优先 |
| NCM_SESSION_FILE | ./data/ncm-session.json | 通过后台二维码授权生成的本机会话文件，使用 JWT_SECRET 加密 |
| ADMIN_USER | admin | 首次初始化的管理员用户名 |
| ADMIN_PASS | admin123 | 首次初始化的管理员密码 |
| SITE_ORIGIN | 空 | 当前仅加载并预留，尚不用于 URL 生成；建议配置为站点对外 Origin |
| GIN_MODE | release | Gin 运行模式 |

CORS_ORIGINS 不要写成任意来源；生产若通过同域 Go 服务访问，填写实际 HTTPS 站点 Origin。开发代理已经处理 /api 与 /uploads，通常无需改前端 API 地址。`NCM_API_BASE_URL` 应指向仅供 Go 服务使用的可信服务，不应暴露给浏览器；首页播放器通过 `/api/music/playlist` 与 `/api/music/songs/:id/url` 获取当前公开歌单和短时播放地址。

Dashboard 的“今日”、近 7 日与 14 日序列按 Go 服务进程的本地时区（time.Local，通常来自宿主机或容器）划分日历日。生产部署应把服务时区设为站点预期时区，并与 MySQL 的时间配置保持一致。

## 生产构建与运行

1. 从示例文件创建生产配置，至少完成以下安全设置：

- 在首次启动前替换默认 ADMIN_PASS；如果数据库里已经有管理员，请登录后台修改密码，单纯修改环境变量不会重置已有账号。
- 为 JWT_SECRET 生成并长期保存至少 32 字节的强随机值，例如使用 openssl rand -hex 32。密钥变化会使现有登录令牌失效。
- 设置 SITE_ORIGIN、精确的 CORS_ORIGINS、GIN_MODE=release 和生产数据库凭据。

2. 构建前端。npm 的 prebuild 会先运行经过路径校验的清理脚本，只清空并重建 server/public，再交给 Vite 输出当前产物。server/uploads 不在脚本管理范围内，也不会被构建删除。

~~~bash
cd web
npm ci
npm run build
~~~

3. 构建 Go 服务。

~~~bash
cd ../server
go build -o blog-server .
~~~

Windows 可把输出名改为 blog-server.exe。部署时必须一起交付 Go 二进制和 server/public，并把进程工作目录设为 server；UPLOAD_DIR 可以配置为与运行目录无关的绝对持久卷路径。Go 服务会直接托管 server/public 的 SPA 产物，不需要在生产运行 Vite。

建议在 Go 服务前配置带 TLS 的反向代理，并只暴露需要的端口。升级前先备份数据库；自动迁移负责创建当前结构，不替代数据库迁移审计或回滚方案。

## 上传文件与备份

生产环境必须把 UPLOAD_DIR 指向有写权限的持久卷，不能放在容器或临时发布目录里。数据库记录与上传文件需要作为同一份站点数据一起备份、校验和恢复；滚动部署时各实例应共享同一持久存储或使用等价的对象存储同步方案。

## 验证命令

后端：

~~~bash
cd server
go test ./...
go vet ./...
~~~

前端：

~~~bash
cd web
npm test -- --run
npm run build
~~~

路由文件契约也可以单独运行：

~~~bash
npm test -- --run tests/route-files.test.js
~~~

## 不应提交的文件

.gitignore 已排除本地 .env、上传目录、Go 二进制、日志、node_modules、前端生成目录、测试/构建缓存以及浏览器测试截图。server/.env.example 是安全占位模板，应保留；任何真实密码、JWT 密钥、数据库备份和上传数据都不应进入版本库。
