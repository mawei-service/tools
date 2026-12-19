# Tools

纯前端工具集合，原生 HTML / CSS / JavaScript，无框架、无构建依赖，部署在 **Cloudflare Pages**。

## 功能

| 工具 | 路径 | 说明 |
| --- | --- | --- |
| JSON 工具 | `/tools/json/` | 格式化、压缩、复制 |
| Base64 | `/tools/base64/` | 编码 / 解码（支持中文，UTF-8） |
| 时间戳 | `/tools/timestamp/` | 多时区转换、时间差计算、日期加减与时间戳互转 |
| Cron 表达式 | `/tools/cron/` | 可视化选择分 / 时 / 日 / 月 / 周，校验并计算未来执行时间 |
| 随机字符串 | `/tools/random/` | 指定长度生成随机串，可配置大小写 / 数字 / 特殊字符 |
| 抖音视频下载 | `/tools/douyin/` | 粘贴抖音分享链接，解析并下载无水印视频 |
| 文本对比 | `/tools/diff/` | 行级与词级对比，语法高亮、差异导航、同步滚动 |
| 代码美化 | `/tools/format/` | 格式化 JSON、JS/TS、CSS、HTML、XML、SQL 与 YAML |
| 文本分析 | `/tools/text/` | 字符 / 中文 / 行数统计、词频、去重与排序 |
| 二维码工具 | `/tools/qr/` | 生成带 Logo 二维码，或上传图片解析内容 |
| Markdown 预览 | `/tools/markdown/` | 实时渲染 Markdown，导出 HTML |
| 计算器与单位换算 | `/tools/calc/` | 基础计算、长度 / 重量 / 温度 / 字节与汇率换算 |
| IP 与 DNS 查询 | `/tools/ip/` | 访问者出口 IP、地理位置与域名 DNS 解析记录 |

## 项目结构

```text
.
├── public/                  # Cloudflare Pages 静态资源目录
│   ├── index.html           # 首页（工具列表 + 搜索）
│   ├── 404.html             # 404 页面
│   ├── _headers             # Cloudflare Pages 响应头
│   ├── favicon.svg
│   ├── robots.txt
│   └── assets/
│       ├── css/style.css    # Apple Design 风格设计系统（含暗色模式）
│       └── js/
│           ├── nav.js       # 共享导航（侧边栏 + 底部 Tabbar）
│           ├── app.js       # 首页工具列表 + 搜索 + 置顶收藏
│           └── douyin.js    # 抖音分享链接解析 / 下载逻辑
├── functions/
│   └── api/
│       ├── douyin.js        # Cloudflare Pages Function：解析抖音分享页
│       └── ip.js            # Cloudflare Pages Function：出口 IP / 地理位置 / DNS 记录
└── README.md
```

## 抖音下载原理

1. 前端解析分享文本中的链接 / 视频 ID（支持 `v.douyin.com` 短链与 `douyin.com/video/...`）。
2. 优先请求 Pages Function `/api/douyin?id=...&url=...`（服务端抓取分享页、解析 `window._ROUTER_DATA`，带 5 分钟缓存）。
3. Function 不可用时回退到公共 CORS 代理（allorigins / codetabs）直接抓取分享页。
4. 视频地址使用 `aweme.snssdk.com/aweme/v1/play/`（无水印、https），CDN 返回 `Access-Control-Allow-Origin: *`，因此浏览器内可直接播放与 Blob 下载。

> 纯静态部署（无 Functions）时第 3 步的代理回退依然可用，只是解析成功率受第三方代理影响。

## 本地开发

```bash
# 带 Pages Function 的完整预览（/api/douyin 与线上一致）
npx wrangler pages dev public

# 纯静态预览（抖音解析走公共代理回退，稳定性取决于代理）
python -m http.server 4173 --directory public
```

## 部署到 Cloudflare Pages（免费）

**Wrangler CLI（当前使用）**

```bash
npx wrangler pages deploy public --project-name=tools --branch=main
```

线上地址：https://tools-4hs.pages.dev/ —— Pages Functions 包含在免费档（每天 10 万次请求），抖音解析接口 `/api/douyin` 就挂在这里，无需自己的服务器。

**Git 集成（可选）**

1. Cloudflare Dashboard → **Workers & Pages** → **Connect to Git**，选中 `mawei-service/tools`。
2. 构建配置：
   - Framework preset：`None`
   - Build command / Deploy command：留空
   - Build output directory：`public`
3. 保存后自动部署；推送 `main` 自动更新。仓库根目录的 `functions/` 会被自动识别为 Pages Functions。
## 设计约定

- 全站遵循 Apple Design 风格：系统字体、分组列表、Liquid Glass 导航、跟随系统的暗色模式、`prefers-reduced-motion` 支持。
- 宽屏（≥900px）使用侧边栏 + 顶栏；窄屏使用底部玻璃 Tabbar。
- 新增工具：在 `public/tools/<name>/index.html` 建页，并在 `public/assets/js/nav.js` 的 `NAV` 与 `public/assets/js/app.js` 的工具列表中登记。
- 首页每行右侧的图钉按钮可以把工具置顶（收藏），状态保存在浏览器 `localStorage`（键名 `tools:pinned`），置顶的工具排在列表最前。
