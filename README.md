# Cloudwaer UI

**Cloudwaer 管理后台** —— Vue 3 + TypeScript + Element Plus，覆盖认证、RBAC、动态网关、自研工作流、博客治理、知识库、代码生成与全局检索。

| | |
|---|---|
| 🛠 在线演示 | **https://admin.cloudwaer.cn/** |
| 🌐 产品入口 | https://www.cloudwaer.cn/ |
| 📝 博客前台 | https://blog.cloudwaer.cn/ |
| 后端仓库 | [ANANAkiX/cloudwaer](https://github.com/ANANAkiX/cloudwaer) |
| 博客前台仓库 | [ANANAkiX/cloudwaer-blog-ui](https://github.com/ANANAkiX/cloudwaer-blog-ui) |

---

## 在线预览

打开 **[https://admin.cloudwaer.cn/](https://admin.cloudwaer.cn/)** 即可体验登录与后台（演示环境验证码可由服务端开关控制）。

### 界面截图

| 首页工作台 | 用户管理 |
|---|---|
| ![首页](docs/screenshots/admin-dashboard.png) | ![用户](docs/screenshots/admin-users.png) |

| 工作流 · 模型设计 | 博客 · 文章管理 |
|---|---|
| ![工作流](docs/screenshots/admin-workflow.png) | ![文章](docs/screenshots/admin-blog.png) |

| 权限管理 | 全局检索 |
|---|---|
| ![权限](docs/screenshots/admin-permission.png) | ![检索](docs/screenshots/admin-search.png) |

更多：[`docs/screenshots/`](docs/screenshots/)（角色、字典、网关、文件、审核中心、知识库、代码生成等）。

---

## 功能概览

| 模块 | 能力 |
|------|------|
| 认证 | 账号密码 / 邮箱登录、注册、GitHub OAuth、验证码三态开关 |
| RBAC | 用户、角色授权、菜单/按钮权限、字典、`v-permission` 指令 |
| 网关 | 动态路由 CRUD、刷新、CSP/模板生成 |
| 工作流 | 模型设计、表单管理、流程申请、监控、任务（会签/或签、版本） |
| 博客治理 | 文章卡片、审核中心、标签/分类/合集、站点设置、博客主管理 |
| 知识库 | 空间、文档树、分享链接 |
| 代码生成 | 数据库连接、表单配置、后端/前端/权限代码预览与打包 |
| 全局检索 | 顶栏 `Ctrl+Shift+S`，`@模块` 过滤，检索源启停 |
| 消息 | 站内信铃铛、消息中心、WebSocket 未读 |

---

## 技术栈

- **框架**：Vue 3 · Vite 5 · TypeScript · Vue Router · Pinia
- **UI**：Element Plus · @element-plus/icons-vue
- **其它**：Axios · vue-i18n · bpmn-js（设计器相关）· CodeMirror · Mermaid · marked

---

## 快速开始

```bash
# 安装依赖（Node.js 18+）
npm install

# 本地开发 → http://localhost:4000
npm run dev

# 生产构建
npm run build

# 类型检查（vue-tsc@2；部分历史大页已 exclude，遗留错误非阻断）
npm run typecheck

# 预览构建产物
npm run preview
```

### 后端对接

`.env`：

```bash
# 指向单体 boot 或网关
VITE_GATEWAY_ORIGIN=http://localhost:9999

# 登录验证码：三态
# true  强制开 | false 关 | 注释则跟随后端全局设置
# VITE_LOGIN_CAPTCHA=false
```

开发代理由 Vite 将 `/api` 转发至 `VITE_GATEWAY_ORIGIN`（详见 `vite.config.ts`）。

**请先启动后端** [cloudwaer](https://github.com/ANANAkiX/cloudwaer)（单体 boot `:9999`），再执行 `npm run dev`。

---

## 目录要点

```text
src/
├── api/            # request.ts 拦截器 + 各业务 API
├── components/     # 通用与业务组件（工作流、搜索、字典…）
├── config/
│   ├── permission.ts   # 按钮权限码（与后端 @PermissionCode / SQL 三方一致）
│   └── app.ts          # 验证码等前端开关
├── layouts/        # MainLayout（侧栏、页签、顶栏搜索）
├── router/         # 动态路由 + 权限守卫
├── stores/         # 用户、消息等 Pinia store
├── style.css       # 主题 token（--cw-*），深色模式适配
└── views/          # 页面（admin / workflow / blog / wiki / codegen / search…）
```

### 登录与会话

- 登录：`POST /auth/login`（`clientId: admin`），Token 存 localStorage
- 定时校验：`startTokenWatcher()` → `/auth/token/valid`（`App.vue` 挂载）
- 401 统一跳转登录；角色变更会热刷新在线 Token 权限

### 按钮权限

```ts
import { checkButtonPermission } from '@/utils/permission'

// permission.ts 中配置 pageKey → 权限码列表
checkButtonPermission('user', 'admin:user:add')
```

或使用全局指令 `v-permission="'admin:user:add'"`（支持数组 OR）。

---

## 部署

构建产物输出 `dist/`。Nginx 需配置 History 路由回退：

```nginx
location / {
  try_files $uri $uri/ /index.html;
}
```

反向代理 `/api` 到后端网关或 boot，并保证 `VITE_GATEWAY_ORIGIN` / 生产 API 地址正确。

---

## 与其它仓库的关系

| 仓库 | 说明 |
|------|------|
| [cloudwaer](https://github.com/ANANAkiX/cloudwaer) | 后端（认证、RBAC、工作流、博客 API…） |
| [cloudwaer-blog-ui](https://github.com/ANANAkiX/cloudwaer-blog-ui) | 博客公开展示与写作端 |
| 本仓库 | **管理后台**（治理、审批、配置） |

产品入口：[https://www.cloudwaer.cn/](https://www.cloudwaer.cn/)

---

## License

MIT（见 `package.json`）
