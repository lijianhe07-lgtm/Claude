# ChargeMAX 管理后台（admin-ui）

基于 CitrineOS 官方 Operator UI 定制的 ChargeMAX 充电桩管理后台。

- 上游来源：`citrineos/citrineos-core` 标签 **v2.1.0**（commit `4fd7599`），目录 `apps/operator-ui`（UI 版本 1.4.0）和它依赖的 `packages/types`。
  从 core v2.1.0 起，Operator UI 已并入 core 仓库并随 core 一起发版，所以 UI 必须与 core 用同一个标签。
- 技术栈：Next.js 15 + React 19 + Refine 5 + Tailwind 4，数据走 Hasura GraphQL，指令走 CitrineOS Core API。
- 许可证：Apache-2.0（见 `LICENSE`），各源文件保留上游版权声明。

## 相对上游的改动

| 内容                                                                          | 位置                                                                           |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 品牌名 ChargeMAX、logo、favicon                                               | `apps/operator-ui/public/logo-*.svg`、`favicon.svg`、`src/lib/utils/config.ts` |
| 品牌配色（浅色主色 `#259C9A`，深色主色 `#19F0C4`）                            | `apps/operator-ui/src/app/globals.css`、`public/gradient*.svg`                 |
| 简体中文（默认语言），保留 English / Português                                | `apps/operator-ui/public/locales/zh-CN/`、`src/lib/utils/consts.tsx`           |
| 侧边栏分组（运行监控 / 设备管理 / 业务管理 / 漫游互联），可按环境变量隐藏菜单 | `apps/operator-ui/src/lib/client/components/main-menu/main-menu.tsx`           |
| 去掉上游的 Roobert 商业字体，改用系统字体（中文显示更好）                     | `apps/operator-ui/src/app/layout.tsx`                                          |
| 工作区精简为只含 UI 和 types 两个包                                           | `package.json`、`pnpm-workspace.yaml`                                          |

## 环境变量（新增）

| 变量                         | 默认值                | 说明                                    |
| ---------------------------- | --------------------- | --------------------------------------- |
| `NEXT_PUBLIC_APP_NAME`       | `ChargeMAX`           | 浏览器标题和 logo 的替代文字            |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | `zh-CN`               | 默认语言，可选 `zh-CN` / `en` / `pt-BR` |
| `NEXT_PUBLIC_HIDDEN_MENUS`   | `partners`            | 逗号分隔，要隐藏的侧边栏菜单            |
| `NEXT_PUBLIC_LOGO_URL`       | `/logo-collapsed.svg` | 侧边栏收起时的图标                      |

地图和地址补全使用 Amazon Location Service（MapLibre GL 渲染），不再使用 Google Maps。这几个变量在运行时读取，改动后重启容器即可，不需要重新构建：

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `AMAZON_LOCATION_API_KEY` | 空 | Amazon Location API key。留空时地图位置显示“地图未配置”，地址补全不可用 |
| `AMAZON_LOCATION_REGION` | `eu-central-1` | key 所在区域 |
| `AMAZON_LOCATION_MAP_STYLE` | `Standard` | 地图样式：`Standard` / `Monochrome` / `Hybrid` / `Satellite` |
| `AMAZON_LOCATION_REFERER` | `NEXTAUTH_URL` 的值 | 服务端调用地址补全时带的 Referer，要落在 key 的 Referer 白名单内 |

key 只需要 `geo-maps:GetTile`、`geo-places:Autocomplete`、`geo-places:GetPlace` 三个动作，并应限制 Referer 为后台域名。key 会下发给已登录的浏览器，不要写进 git。

其余变量（Hasura 地址、Core 地址、管理员账号等）与上游一致，见 `apps/operator-ui/.env.local` 和 `apps/operator-ui/README.MD`。
`NEXT_PUBLIC_*` 变量在构建时写入前端，改动后需要重新构建镜像。
`.env.local` 里的密码和密钥是上游的本地开发默认值，生产环境必须全部替换。

## 开发与构建

需要 Node.js ≥ 24.16 和 pnpm 10。

```bash
pnpm install
pnpm dev          # 先构建 types，再启动 UI，http://localhost:3000
pnpm build        # 生产构建
```

Docker 镜像（构建上下文是本目录）：

```bash
docker build -f apps/operator-ui/Dockerfile -t chargemax-admin-ui .
```

## 跟进上游版本

core 发新版后，把新标签的 `apps/operator-ui` 和 `packages/types` 与本目录做三方合并（以 v2.1.0 为基准），
重点检查上表列出的文件，并把上游 `public/locales/en` 里新增的词条补译到 `zh-CN`。

## ChargeMAX 业务页面

菜单"ChargeMAX 业务"下的五个页面：SN 管理、绑定与分享（含夺回审核）、固件升级、App 用户、操作日志。代码在 `apps/operator-ui/src/lib/client/pages/mg/` 和 `src/lib/client/mg/`，文案在 `public/locales/*/mg.json`。

数据不走 Hasura，而是来自 mg-app-api：

```
浏览器 → POST /api/mg/<名称>（Next.js 服务器端，先检查登录会话）
       → POST <MG_APP_API_URL>/admin/svc/<名称>（容器内网，带服务令牌）
```

需要的环境变量（都只在服务器端，运行时读取，不会打进前端包）：

| 变量                 | 说明                                                   |
| -------------------- | ------------------------------------------------------ |
| `MG_APP_API_URL`     | mg-app-api 的内网地址，如 `http://mg-app-api:8787`     |
| `MG_ADMIN_SVC_TOKEN` | 服务令牌，至少 32 位，必须和 mg-app-api 的同名变量一致 |

没配置或 mg-app-api 还没升级时，页面会提示"业务接口还没有接通"，其他页面不受影响。mg-app-api 一侧需要带 `biz.mjs` / `sn.mjs` 的版本。

## Multiple apps (white label) and sub-accounts

- **Apps**: each app (ChargeMAX, NYelectric, …) is a brand on the same backend. Chargers and app users belong to one app. The sidebar selector filters every business page to one app and re-skins the UI with that app's colours and logo (`/apps`, super admin only).
- **Accounts** (`/accounts`, super admin only): sub-accounts stored in mg-app-api with a type (super, staff, manufacturer, customer operator), visible apps, pages, read-only flag and batch prefixes. The admin from the environment variables stays the built-in super admin.
- Sign-in tries the built-in admin first, then mg-app-api (`/admin/svc/auth/login`, server side only). `/api/mg/*` forwards the account id and the selected app; mg-app-api loads the permissions on every request and filters the data.
- Accounts limited to apps or batches cannot use the upstream pages (Hasura and the core API cannot be filtered). In production the reverse proxy must enforce this: send its auth sub-request for `/v1/graphql` and `/core/*` to `GET /api/mg-gate` (204 allow, 401 not logged in, 403 limited account).
