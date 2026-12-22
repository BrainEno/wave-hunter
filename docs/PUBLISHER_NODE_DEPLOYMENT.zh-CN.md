# 跨源出版商节点部署指南（静态 HTTPS）

> **语言 / Language:** [English](PUBLISHER_NODE_DEPLOYMENT.md) | **简体中文**

WaveHunter 在 `public/fictional-nodes/` 目录下内置了三座预先生成的独立虚构出版商节点：

| 节点目录 | 网络名称 | Manifest 与网络文件 | 指南数据产物 |
| --- | --- | --- | --- |
| `public/fictional-nodes/lantern-grove/` | `fictional_publisher` | `agent-manifest.json`, `fictional_publisher.network.json` | `guidelines.json` |
| `public/fictional-nodes/briarwood/` | `briarwood_speculative` | `agent-manifest.json`, `briarwood_speculative.network.json` | `guidelines.json` |
| `public/fictional-nodes/copper-harbor/` | `copper_harbor_poetry` | `agent-manifest.json`, `copper_harbor_poetry.network.json` | `guidelines.json` |

三座节点均为**纯静态 JSON 目录**，无需任何后端服务器、数据库或付费托管。

## 托管要求：真正独立的 HTTPS 源（Distinct Origins）

Open Agentic Web MVP Profile 0.2 要求对等节点位于**真正不同的 HTTPS 源**（不同的协议/主机名/端口，而非同一域名下的不同路径）。免费静态托管方案包括：

- **Cloudflare Pages**（创建三个独立项目，例如 `wh-lantern-grove.pages.dev`、`wh-briarwood.pages.dev`、`wh-copper-harbor.pages.dev`）
- **Netlify**（创建三个独立站点）
- **GitHub Pages**（使用独立仓库或独立子域名）

## 必需的 CORS 与 Content-Type 响应头

每个出版商节点源在返回 `agent-manifest.json`、`<network>.network.json` 与 `guidelines.json` 时必须附带以下响应头：

```text
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, HEAD, OPTIONS
Content-Type: application/json; charset=utf-8
X-Content-Type-Options: nosniff
```

若使用 Cloudflare Pages 或 Netlify，可将以下 `_headers` 文件置于每个节点部署目录根部（或直接复制 `deploy/publisher-nodes/_headers`）：

```text
/*
  Access-Control-Allow-Origin: *
  Access-Control-Allow-Methods: GET, HEAD, OPTIONS
  X-Content-Type-Options: nosniff

/*.json
  Content-Type: application/json; charset=utf-8
```

## 维护者部署核对清单

1. 部署前先重新生成并校验静态节点产物：
   ```bash
   pnpm nodes:check
   ```
2. 将 WaveHunter 主应用（执行 `pnpm build` 生成的 `dist/`）部署至主 HTTPS 源（例如 `https://wavehunter.pages.dev`）。
3. 将 `public/fictional-nodes/` 下的三个子目录分别部署到各自独立的 HTTPS 源，并附带上述 `_headers` 文件。
4. 在干净终端中校验 CORS 与 JSON 响应头：
   ```bash
   for origin in https://<lantern-origin> https://<briarwood-origin> https://<copper-origin>; do
     curl -sI -H "Origin: https://<wavehunter-origin>" "$origin/agent-manifest.json"
     curl -sI -H "Origin: https://<wavehunter-origin>" "$origin/guidelines.json"
   done
   ```
   确认返回 `HTTP/2 200`、`access-control-allow-origin: *` 以及 `content-type: application/json`。
5. 在干净浏览器中打开部署后的 WaveHunter HTTPS 地址，加载官方 `nsDeploy` 运行时，逐个输入独立 HTTPS 网络地址，完成显式授权并在 `docs/OPEN_AGENTIC_WEB_COMPLIANCE.md` 中记录验证日期、浏览器版本与公开 URL。
