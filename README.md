# 局域网蛇对战 · 前端

「局域网多人蛇对战」H5 客户端。独立代码仓库，只做渲染与输入采集，**不含任何游戏判定**（移动、碰撞、吃食物、死亡、排名全部由后端权威计算）。

技术栈：Vue 3 + Vite 5 + TypeScript + Pinia + Vue Router，游戏画面走原生 Canvas 2D（未引入游戏引擎）。

## 快速开始

```bash
npm install

# 后端需先启动在 8080（见 ../backend/README.md）
npm run dev          # http://localhost:5173，/api 与 /ws 已代理到 8080
```

`vite.config.ts` 中已配置代理，开发时无需改后端地址：

| 前端路径 | 代理目标 |
| --- | --- |
| `/api/*` | `http://127.0.0.1:8080` |
| `/ws` | `ws://127.0.0.1:8080`（`ws: true`） |

生产部署时前端 `dist/` 由后端托管（后端配置项 `Snake:StaticRoot` 指向该目录），同源访问，无需代理。

## 目录结构

```
src/
  pages/         路由页面
    HomeView       首页：创建房间 / 输入房号加入
    JoinView       加入页：6 位房号、数字键盘、失败锁定
    LobbyView      房间大厅：玩家列表、准备、设置、二维码邀请
    PlayView       对局页：Canvas + HUD + 摇杆 + 排行榜
    ResultView     结算页：排名、统计、再来一局
    SpectateView   观战页：只读，无输入
  components/    UI 组件
    GameCanvas     画布容器，把 rAF 循环与 Vue 响应式隔离
    HudBar         顶部 HUD（计时、房号、延迟、加速状态药丸）
    Leaderboard    实时排行
    PlayerCard     大厅玩家卡片（准备态、房主标记）
    SettingsPanel  房主设置（时长、地图、加速开关、人数上限、累计模式）
    Joystick       移动端虚拟摇杆（20% 死区）
    QrPanel        邀请二维码（qrcode 库本地生成，不依赖外网）
    ToastHost / ConfirmDialog
  game/          渲染与输入（纯 TS，可单测）
    renderer.ts     GameRenderer：rAF 主循环、插值绘制、粒子、蛇头朝向
    interpolate.ts  toPoints / interpolateBody / headDistance（100ms 插值核心）
    input.ts        InputController：键位映射、反向拦截、30 次/秒节流
  net/           网络层
    http.ts         fetch 封装 + ApiError
    socket.ts       SocketClient：自动重连（1/2/4/8s 退避）、心跳、消息队列、on(type)
    client.ts       单例装配 + connectionState / latencyMs
    bindings.ts     把 socket 事件桥接到 Pinia（SESSION_REPLACED / TOKEN_EXPIRED 等）
  stores/        Pinia
    room.ts         房间与席位（token 持久化到 localStorage）
    game.ts         快照缓冲区（latest 为普通对象，不进响应式）、HUD 250ms 节流
  types/protocol.ts  与后端 DTO 一一对应的类型 + ERROR_TEXT 文案表
  styles/global.css  设计令牌与全局样式（含 ≤640px 竖屏适配）
  ui/toast.ts        轻量 toast
  utils/storage.ts   localStorage 安全读写
scripts/
  e2e-smoke.mjs   联调冒烟脚本（36 项断言，见下）
  ui-check.mjs    无头 Edge + CDP 截图自检（可传宽高做移动端）
```

## 命令

```bash
npm run dev            # 开发服务器（含 HMR）
npm run build          # 类型检查 + 生产构建，产物在 dist/
npm run preview        # 预览构建产物
npx vitest run         # 单元测试（12 例：输入节流/反向拦截、插值）
```

构建预算：主包 gzip 约 67 KB（预算 90 KB）。

## 测试脚本

### 联调冒烟 `scripts/e2e-smoke.mjs`

真实起后端 + WebSocket 连接，覆盖 36 项断言：建房/加入/取名去重/准备/开局/快照频率/方向输入生效/撞墙死亡与复活/吃食物加分/观战只读/结算排名/再来一局/断线重连/顶号踢下线/tick P95。

```bash
# 先启动后端（8080），再执行
node scripts/e2e-smoke.mjs
# 或指定地址
node scripts/e2e-smoke.mjs --base http://127.0.0.1:8080
```

### 界面自检 `scripts/ui-check.mjs`

用无头 Edge + Chrome DevTools Protocol 打开页面，采集 `window.onerror` 与 console error，并截图到 `.ui-shots/`。

```bash
node scripts/ui-check.mjs                            # 桌面 1280×900
node scripts/ui-check.mjs --width 390 --height 844   # 移动端竖屏
node scripts/ui-check.mjs --base http://127.0.0.1:5173   # 指向 Vite dev server
node scripts/ui-check.mjs --out .ui-shots/mobile     # 指定截图目录
```

脚本默认连接 `127.0.0.1:9222`，需要先起一个带调试端口的浏览器：

```bash
"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  --headless=new --disable-gpu --remote-debugging-port=9222 \
  --user-data-dir=/tmp/edge-snake about:blank
```

## 与后端契约的补充约定

以下字段不在原始 PRD 的接口清单里，是实现中为联调补全的，后端 `Contracts/Wire.cs` 为唯一事实源：

- `snapshot.scores[]`：每帧附带全部玩家计分（`score`/`kills`/`maxLength`/`deaths`/`alive`），前端排行榜直接消费，避免额外请求。
- `room.matchStartedAt`：客户端据此与服务端 `remainSec` 对齐计时显示。
- 错误码 `SESSION_REPLACED`、`INVALID_SETTINGS`、`ROOM_LIMIT_REACHED` 为新增，已同步进 `types/protocol.ts` 的 `ERROR_TEXT`。

## 实现口径（容易踩坑的点）

- **自己直取最新帧、其他玩家 100ms 插值**：本地操作零延迟感，远端平滑。插值逻辑在 `game/interpolate.ts`，纯函数、有单测。
- **快照不进 Vue 响应式**：`game.latest` 是普通对象，渲染循环直接读；只有 HUD/排行榜这类文本按 250ms 节流同步到响应式状态，避免 20Hz 触发组件重渲染。
- **反向输入前端先拦**：`InputController` 与后端 `InputHub` 双重校验，反向指令直接丢弃（不排队），防止 180° 自杀。
- **断线不清席位**：`token` 存 localStorage，重连时带 `resume` 恢复；收到 `SESSION_REPLACED` 才清空并回首页。
- **移动端竖屏**：`.play-stage` 用 `height: min(62vh, 560px)` 而非固定 16:9，避免 HUD 与摇杆重叠。

## 约定

- 不提交 `node_modules/`、`dist/`、`.env*`（`.env.example` 除外）、日志与截图目录。
- 环境变量走 `.env`，仓库只保留 `.env.example`。
