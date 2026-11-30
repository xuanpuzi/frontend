# 局域网蛇对战 · 前端（client）

独立代码仓库，承接「局域网多人蛇对战」的客户端渲染与输入。

**技术栈（见 `../局域网蛇对战_技术方案.md`）**：Vue 3 + Vite + TypeScript，渲染走原生 Canvas 2D，零游戏判定（判定全部在服务端）。

## 目录规划

```
src/
  components/   UI 组件
  views/        页面（大厅 / 对局 / 结算）
  game/         Canvas 渲染与插值
  net/          WebSocket 客户端与协议
  stores/       Pinia 状态
  types/        与后端共享的协议类型
```

## 常用命令（脚手架生成后）

```bash
npm install
npm run dev
npm run build
```

## 约定

- 不提交 `node_modules/`、`dist/`、`.env*`（示例文件除外）与日志。
- 环境变量统一走 `.env` 文件，仓库内只保留 `.env.example`。
