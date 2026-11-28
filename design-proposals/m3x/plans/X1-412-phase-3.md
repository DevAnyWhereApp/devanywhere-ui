# X1-412 第 3 期（外壳）子计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建成三层空间画布外壳——L2 星座世界（含星尘）、缩放状态机与 trail、URL 路由、L1 项目星座、L0 壳与 dock、节点/FAB 菜单、新建会话落位、空态与压力装置态（计划 §7.5 第 3 期，N01、N04、N12）。

**Architecture:** 视图模型层（`viewmodels.ts`）把 `Project`/`ProjectSession` 映射成与 SSOT 数据字面量同构的 VM；渲染层按 SSOT 自己的 JS 模板（`nodeHTML`/`renderWorld`/`renderL1`）逐元素复刻成 React 组件；导航引擎（`useM3xNav`）移植 SSOT 的缩放状态机并按 §4.3 同步 URL；固定装置经同一 VM 层吃 `demo-data.json`，让"真实数据"与"演示数据"走同一条渲染路径。

**Tech Stack:** React 18 + TypeScript、react-router-dom ^6.8.1（已在依赖树）、@playwright/test 1.65.1、vitest。

**Spec:** 上位计划 `design-proposals/m3x/X1-412-REFACTOR-PLAN.md` §4（目标架构）、§7.5 第 3 期表（范围/来源/判据，本子计划不得改动这三样）；SSOT = `design-proposals/m3x/design-X1-refine-412.html`；补稿 = `design-X1-412-sup-01.html`（C24、C29 状态，CP2 已批准）。

## Global Constraints

- 生成的切片（`src/m3x/generated/**`）禁止手改；要改样式改 SSOT，走 §5.2。
- DOM 契约（§4.2）：ID 与 class 名不改；动态内容 DOM 以 SSOT 的 JS 模板为准；sprite 原始字符串挂载；`data-full-bleed` 照留。
- 对账豁免只能引用 `X1-412-DEVIATIONS.md` 里**已批准**的编号（`tests/design-parity/deviations.ts` 强制）。
- 级联顺序 = 切片表顺序（§3.2）；App 自己的手写 CSS 只有 `src/m3x/styles/o01-root.css`（+ 第 8 期的 o02）。
- npm install 一律 `HUSKY=0`；服务端全量测试不与其它重活并行（V-27）。
- 偏好持久化只走 `writeUserPreference`（服务端同步），不改数据库（§7.5 任务 3.1 判据）。
- 文案：本期 DOM 内的静态中文逐字取自 SSOT（W1 连文本一起比）；i18n 键位成对补齐放在第 9 期回填（与第 1 期 `CanvasTopBar` 既有先例一致——本条是对 §4.6 时机的一个明确选择，随子计划一并请用户确认）。
- 每个任务收尾：全绿（`npm run test:client` + 该任务新增的对账/单测）→ commit（conventional 中文 message）。

## Review Focus

1. **随机数调用顺序（W3 全画布比对的隐形雷）**：SSOT 里星尘 IIFE 在脚本加载时先吃 34×4 次 `Math.random`，`renderWorld` 再给每个节点吃 2 次（duration、delay，L1992-1996）。harness 用固定种子替换 `Math.random`（harness.ts:25），两侧要逐次相等，App 固定装置的取用顺序必须与 SSOT 完全一致——星尘 IIFE 先于 init() 的 renderWorld。→ 任务 2 的黄金调用序列单测钉住。
2. **真实数据形态**：超长标题（`title` 无省略时的布局）、0 会话项目、200+ 会话项目、emoji、纯英文。→ 任务 7 压力装置 + W5 归零，任务 8 空态可达。
3. **缩放动画期间的交互**：720ms 过渡进行中再点另一个节点/快速 Esc。→ 任务 4 的状态机单测（busy 期间入队/忽略的裁定）+ 键盘任务。
4. **浏览器历史边界**：直接落地 `/session/:id`（instant）、在第一层按后退（history 空）、连续多次后退跨层。→ 任务 4 路由测试。
5. **档位切换瞬间的层级**：compact 只允许 L2 起步（SSOT `setSize` 的 compact 分支 L2780-2783）；L0 中途切到 expanded 时 dock 消失、面板仍在。→ 任务 6 的档位×层级矩阵测试。

---

## 执行拓扑（子代理分批 + 每批独立评审）

| 批 | 任务 | 执行者 | 文件所有权（防冲突） |
|---|---|---|---|
| 1 | 任务 1（viewmodels） | 单个实现代理 → 独立评审代理 | `src/m3x/viewmodels.ts`、`src/m3x/tests/viewmodels.test.ts` |
| 2 | 任务 2（世界渲染+星尘）∥ 任务 3（压力装置） | 两个实现代理并行 → 各自独立评审 | 任务 2：`src/m3x/shell/{World,Constellation,Node,Stars}.ts(x)`、`src/m3x/motion/seededRandom.ts`、`src/m3x/tests/world.test.tsx`；任务 3：`src/m3x/fixture/stress.ts`、`tests/design-geometry/stress.spec.ts` |
| 3 | 任务 4（缩放状态机+URL）∥ 任务 5（节点菜单/FAB/新建会话） | 两个实现代理并行 → 各自独立评审 | 任务 4：`src/m3x/shell/{useM3xNav.ts,ZoomTrail.tsx}`、`src/m3x/App.tsx`、`src/m3x/fixture/DesignFixturePage.tsx`、`vite.config.js`、`tests/design-parity/zoom-frames.spec.ts`、`src/m3x/tests/nav.test.tsx`；任务 5：`src/m3x/shell/FabMenu.tsx`、`src/m3x/shell/Node.tsx` 的事件层、`src/m3x/tests/nodeMenu.test.tsx` |
| 4 | 任务 6（L1）∥ 任务 7（L0 壳/dock/键盘） | 两个实现代理并行 → 各自独立评审 | 任务 6：`src/m3x/shell/ProjectLayer.tsx`、`src/m3x/tests/l1.test.tsx`；任务 7：`src/m3x/shell/{ImmersiveLayer.tsx,Dock.tsx,keyboard.ts}`、`src/m3x/tests/keyboard.test.tsx` |
| 5 | 任务 8（空态 C24）+ 集成（菜单动作接导航引擎、l2.canvas 全画布状态、可达性测试） | 单个集成代理 → 独立评审 | 追加 `states.ts`/`fixture/states.tsx`（只追加）、`tests/reachability/shell.spec.ts` |
| 6 | 任务 9（收尾：全门禁、rebase、记录、CP3） | 主会话（原生） | 文档与记录 |

共享文件纪律（§7.7）：`tests/design-parity/states.ts`、`src/m3x/fixture/states.tsx`、`X1-412-DEVIATIONS.md` **只允许追加**。每批合并后由集成者跑一次全量对账。

每个对账状态的两侧驱动脚本（designSetup / fixture / interact）在对应任务里给出具体内容。

---

### 任务 1：视图模型与映射（= §7.5 任务 3.1）

**Files:**
- Create: `src/m3x/viewmodels.ts`、`src/m3x/tests/viewmodels.test.ts`

**Interfaces:**
- Consumes: `Project`、`ProjectSession`（`src/shared/types.ts:188-227`）；`attentionSessionIds: ReadonlySet<string>`；`readUserPreference`/`writeUserPreference`（`src/shared/userSettings.ts:158-192`）
- Produces（后续所有任务依赖，签名锁定）:

```ts
export type AccentIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type NodeVM = {
  id: string; title: string; provider: string; icon: string;      // icon 按 PROV_IC[p] || 'i-chat'（SSOT L1894-1895）
  st: 'run' | 'idle' | 'attn'; unread: number; msgs: number;
  accent: AccentIndex; nx: number; ny: number; summary: string;
};
export type ConstellationVM = {
  id: string; name: string; accent: AccentIndex;
  x: number; y: number; w: number; h: number;                     // 百分比；已有项目取持久化，缺省按 placeProject
  sessions: NodeVM[];
};
export type ToolVM = { id: string; name: string; icon: string; accent: AccentIndex; sub: string; dashed: boolean };
export const acc: (k: number) => string;                          // 'var(--aN)'（SSOT L1920）
export function toNodeVM(s: ProjectSession, ctx: { isRunning: boolean; needsAttention: boolean; accent: AccentIndex; pos?: { nx: number; ny: number } }): NodeVM;
export function toConstellationVM(p: Project, index: number, opts: { isRunning: (sessionId: string) => boolean; attention: ReadonlySet<string>; layout?: CanvasLayout }): ConstellationVM;
export const TOOL_META: Readonly<Record<string, { icon: string; accent: AccentIndex; dashed?: boolean }>>;  // SSOT L1910-1916 的静态三件：term i-sqterm/a1、files i-folder/a4、git i-branch/a5、board i-board/a2、stats i-stats/a3+dashed
export function toToolVM(id: string, sub: string): ToolVM;        // sub 动态（git 分支状态、files 改动数等，由调用方在后续期接入；本期固定装置用 demo-data 的 subs）
export function placeProject(index: number, total: number): { x: number; y: number; w: number; h: number; a: AccentIndex };
export type CanvasLayout = { nodes: Record<string, { nx: number; ny: number; a: AccentIndex }>; projects: Record<string, { x: number; y: number; w: number; h: number; a: AccentIndex }> };
export const LAYOUT_KEY = 'm3xCanvasLayout';
export function readLayout(): CanvasLayout;                       // readUserPreference(LAYOUT_KEY, {nodes:{},projects:{}})
export function saveLayout(next: CanvasLayout): void;             // JSON 相等即跳过，writeUserPreference
export function nextNodePlacement(sessionCount: number): { nx: number; ny: number; a: AccentIndex };  // SSOT L2299：nx=12+(n*9)%60, ny=18+(n*13)%58, a=n%6，n=push 后的会话数
```

**落位规则（placeProject，DEC-05 + C29 补稿件，CP2 已批准；2026-11-28 订正——初稿误读为"混合落位"，以补稿提议原文为准）**：
- `total ≤ 3`：全部项目依次用 SSOT 写死的三个槽位（SSOT L1896-1903 原值，含 accent）：`{x:3, y:10, w:52, h:64, a:0}`、`{x:59, y:6, w:38, h:44, a:1}`、`{x:58, y:58, w:39, h:34, a:3}`。
- `total ≥ 4`：**全部项目**改排进等分网格（补稿 L2363 提议原文「从第 4 个起，全部项目改排进等分网格」；L1443 插画五个星座全部在网格位）。通式：`cols = ceil(sqrt(total))`、`rows = ceil(total/cols)`；`w = (94 − (cols−1)×3) / cols`（cols=3 → 29.33，与插画逐值相等）；`h = (88 − (rows−1)×3) / rows`（rows=2 → 42.5，与插画逐值相等；rows≥3 时格子变矮以保住"格间距 3%、四周留边 6/94"的已批准不变量）；`x = 3 + col×(w+3)`、`y = 6 + row×(h+3)`；`a = index % 6`（插画 sup0-4 即 a1..a5）。`total = projects.length` 由调用方传入。多行格子变小、项目极多时的呈现策略（平移缩放/只显示最近与星标）是补稿 L2365 明示的待用户定事项，CP3 一并请裁定。

- [ ] **Step 1 写失败测试**（`src/m3x/tests/viewmodels.test.ts`，vitest + node 环境）：
  - §4.4 每条映射规则一测：`title` 取 `title ?? name ?? summary`；`provider` 取 `provider ?? __provider`；`icon` 回退 `i-chat`（kimi 用例）；`st` 三态真值表（run > attn > idle 优先级：isRunning 优先，其次 attention）；`msgs=messageCount`；`summary` 空串兜底。
  - `nextNodePlacement` 与 SSOT L2299 公式逐值相等（n=0..7 的表格断言）。
  - `placeProject`：total≤3 时逐字段等于 SSOT 三个槽位原值（含 a:0/a:1/a:3）；total=5 时全部 5 项在网格且 cols=3、逐值等于 C29 插画（w=29.33、x 间距 32.33、首行 y=6、次行 y=51.5）；total=4 时 cols=2（2×2，即 DEC-05 的表述）；total=7 时 rows=3、h=27.33、全部底边 ≤ 94 不越界；同一 total 下位置互不重叠；`a` 循环 0-5。
  - 演示数据等价：`import demo from '@/m3x/generated/demo-data.json'`，把 `PROJECTS` 经 `toConstellationVM`/`toNodeVM`（ctx 按演示语义：p2p-1 运行中、dui-3 需注意，见 demo 数据的 st 字段）、`TOOLS` 经 `toToolVM(id, s)` 映射后，与 SSOT 的字面量结构逐字段相等——这条测试把"渲染层只吃 VM"与"SSOT 数据即 VM 形状"焊死。
  - `readLayout`/`saveLayout` 往返 + 未设置时不写存储（与主题引擎同款边界）。
- [ ] **Step 2 跑** `npx vitest run src/m3x/tests/viewmodels.test.ts` → FAIL（模块不存在）。
- [ ] **Step 3 最小实现** `viewmodels.ts`。
- [ ] **Step 4 跑** → PASS。
- [ ] **Step 5 Commit**: `feat(m3x): 视图模型与 SSOT 数据模型对齐（含落位与画布布局偏好）`

---

### 任务 2：世界渲染 + 星尘（= §7.5 任务 3.2 + 3.3）

**Files:**
- Create: `src/m3x/shell/World.tsx`、`src/m3x/shell/Constellation.tsx`、`src/m3x/shell/Node.tsx`、`src/m3x/shell/Stars.tsx`、`src/m3x/motion/seededRandom.ts`、`src/m3x/tests/world.test.tsx`
- Modify: `src/m3x/fixture/states.tsx`（追加 `WorldState`）、`tests/design-parity/states.ts`（追加 `l2.world`）

**Interfaces:**
- Consumes: 任务 1 全部；`demo-data.json`；`Sprite`（`src/m3x/ui/Sprite.tsx`）；`Icon`（`src/m3x/ui/Icon.tsx`）
- Produces:
  - `<World constellations={ConstellationVM[]} level={ZoomLevel} onOpenProject onOpenNode onNodeMenuAction? />` —— 渲染 `<div id="world">` 内的全部 `<section class="constellation">`；DOM 逐元素等于 `renderWorld()`（SSOT L1979-2011）+ `nodeHTML()` 外层（L1988）+ 内层（L1922-1937）。
  - `<Stars />` —— 34 颗 `span.star`，容器 `div[aria-hidden]`，`position:absolute;inset:0;pointer-events:none`，插在 `#world` 之前（SSOT L2885-2894）。
  - `seededRandom(id: string): () => number` —— 线性同余（与 harness 的 SEED 同族），按节点/星 id 派生种子；**产品用**（重渲染不跳变，DEV-009）。

**固定装置的随机数必须逐次对齐 SSOT（Review Focus 1）**：
- SSOT 顺序：脚本加载 → 星尘 IIFE（34 星 × [left, top, delay, duration] 各 1 次 rand）→ `init()` → `renderWorld()`（每节点 [duration, delay] 各 1 次 rand）。
- 固定装置渲染 `WorldState` 时按同一顺序取用 `Math.random`（固定装置里**不用** seededRandom——harness 已给两侧同一 SEED，序列一致则值一致；seededRandom 只在产品运行时用）。
- 单测钉住：注入计数 rng，断言 Stars 恰取 136 次、World 恰每节点 2 次，顺序为先星后节点。

**节点微漂动画**：`animation-duration = (7.5 + rand*5)s`、`animation-delay = -rand*8`s（内联 style，L1992-1994）。

- [ ] **Step 1 写失败测试**（`world.test.tsx`，vitest + jsdom）：
  - `World` 渲染的骨架（`world.test.tsx` 里对 `renderToWorldHtml(World…)` 输出——组件树用 `renderToStaticMarkup` 后与从 SSOT 模板手抄的期望 HTML 串比较，去掉随机时长/delay 再比）。
  - `st` class 映射：run/idle/attn；`unread` 非零才渲染 `unread-badge`；`st-dot` 的 title 三态。
  - 星座定位 4 值 + `--ca` 内联样式逐字符等于 VM。
  - `seededRandom('dui-1')` 两次调用序列相等；不同 id 序列不同。
  - reduced-motion：`matchMedia` mock 为 reduce 时 `Stars` 返回 null。
- [ ] **Step 2 跑** → FAIL。
- [ ] **Step 3 实现**。菜单/点击先留 `onXxx` 回调 prop（任务 4/5 接线）；`data-open-proj`、`data-node`、`data-proj`、`tabindex`、`title` 属性照抄。
- [ ] **Step 4 跑** → PASS。
- [ ] **Step 5 对账状态登记**：
  - `fixture/states.tsx` 追加 `WorldState`：`useMemo` 里按 SSOT 顺序消费 `Math.random` → `demo-data.json` 经 `toConstellationVM` 映射 → `<Stars/><World …/>`。
  - `tests/design-parity/states.ts` 追加：

```ts
{
  id: 'l2.world', sizes: ['expanded', 'medium', 'compact'], root: '#world',
  // init() 启动即 renderWorld（SSOT L2895-2896），harness 的 setSize 后仍停在 L2，无需 setup/interact
},
```
- [ ] **Step 6 跑** `npm run parity -- --grep l2.world`（3 档 × 4 主题 = 12 用例）→ W1/W2/W3 全过（根隔离，顶栏/星尘不计入）。
- [ ] **Step 7 Commit**: `feat(m3x): 移植星座世界渲染与星尘（W1-W3 三档全过）`

---

### 任务 3：压力装置态（= §7.5 任务 3.8）

**Files:**
- Create: `src/m3x/fixture/stress.ts`、`tests/design-geometry/stress.spec.ts`

**Interfaces:**
- Consumes: 任务 1 的 VM 与 `placeProject`/`nextNodePlacement`
- Produces: `makeStressWorld(kind: 'sessions50' | 'sessions200' | 'longTitles' | 'english' | 'emoji'): ConstellationVM[]` —— 固定装置专用数据工厂（不入产品）。

- [ ] **Step 1 写失败测试**（Playwright，geometry project）：固定装置加 `?state=l2.stress&kind=sessions200`（任务 2 的 WorldState 扩展读 `kind`；fixture 参数通过 `ParityState.fixture` 传递，harness.ts:129 已支持），跑 W5 四类审计（横向溢出 / 矩形相交 / compact 触控目标 / 文本溢出）断言发现数 = 0。
- [ ] **Step 2 跑** → FAIL（fixture 还不认 kind）。
- [ ] **Step 3 实现** `stress.ts`：单项目 50 / 200 会话（nx/ny 按 `nextNodePlacement`，允许重叠——判据只查 W5 四类，不查节点相切）；超长标题 40+ 汉字；英文长词；emoji 混排。
- [ ] **Step 4 跑** `npm run geometry` → PASS。
- [ ] **Step 5 性能钉**：同 spec 里 `sessions200` 首帧断言——`performance.now()` 从挂载到 `#world .node` 全部出现 < 100ms（Playwright `page.evaluate` 内测量，3 次取中位）。
- [ ] **Step 6 Commit**: `test(m3x): 压力装置态与 W5 归零线（50/200 会话、超长标题、英文、emoji）`

---

### 任务 4：缩放状态机、trail 与 URL（= §7.5 任务 3.5）

**Files:**
- Create: `src/m3x/shell/useM3xNav.ts`、`src/m3x/shell/ZoomTrail.tsx`、`src/m3x/tests/nav.test.tsx`、`tests/design-parity/zoom-frames.spec.ts`
- Modify: `src/m3x/App.tsx`（挂路由 + 三层容器骨架）、`src/m3x/fixture/DesignFixturePage.tsx`（l1./l0. 状态的容器）、`vite.config.js`（dev fallback 中间件）

**Interfaces:**
- Consumes: `CanvasRoot`（已有）；任务 1 的 VM；`demo-data.json`（固定装置）
- Produces:

```ts
export type M3xRoute =
  | { name: 'canvas' }                                  // /
  | { name: 'project'; projectId: string }              // /project/:projectId
  | { name: 'session'; sessionId: string }              // /session/:sessionId
  | { name: 'tool'; projectId: string; tool: 'terminal' | 'files' | 'git' | 'board' | 'stats' };  // /project/:projectId/:tool
export function useM3xNav(projects: ConstellationVM[]): {
  route: M3xRoute;
  level: 0 | 1 | 2;
  openProject(projectId: string, originEl?: Element | null): void;   // openProject（SSOT L2165-2177）
  openNode(sessionId: string, opts?: { instant?: boolean }): void;   // openNode（L2209-2225）
  openTool(tool: string, projectId?: string): void;                  // openTool（L2226-2243）
  toCanvas(opts?: { instant?: boolean }): void;                      // toCanvas（L2244-2252）
  setPane(pane: string): void;                                       // setPane（L2261-2265）
  pane: string;
};
```

**移植对照**（逐函数）：`setLevel`（L2152）、`zoomShow/zoomHide/showInstant/hideInstant`（L2153-2164，`.zpre` 强制 reflow、RM 时 30ms/否则 720ms）、`openProject`（origin 缺省 ox=50,oy=40；有 originEl 按其中心相对 world 计算 clamp 8-92；world 加 `.zfocus`）、`openNode`（ox/oy 按节点中心；lv 迁移 2→1→0 或 2→0）、`toCanvas`、trail 点击绑定（L2253-2259）。React 化裁定：`.show`/`.zpre`/`.zfocus` 用 ref + classList 直接操作 DOM（与 SSOT 同款，动画时序不能走重渲染）。

**URL（§4.3 表，逐行实现）**：
- `react-router-dom` 的 `BrowserRouter`，basename = `import.meta.env.BASE_URL` 去尾（`/m3x.html` 也不在其内——开发期五个路径由 dev 中间件回落到 `m3x.html`；生产期第 10 期入口互换后天然成立）。
- `vite.config.js` `configureServer` 追加中间件：GET 命中 `/`、`/project/:id`、`/session/:id`、`/project/:id/:tool` 时 rewrite 到 `/m3x.html`（**仅 dev**；`npm run build` 产物不变）。
- 直接落地 L0/L1 URL → `instant=true`（不播入场，SSOT L2206 的 instant 语义）；浏览器后退 = 逐层退场动画；前进 = instant 重进。
- `data-size` 不入 URL；`data-bubble` 不入 URL（§4.3）。

**路由测试**（`nav.test.tsx`，vitest + jsdom，MemoryRouter 包裹）五种 URL 各一条：`/`→lv2；`/project/p1`→lv1 且选中 p1；`/session/s1`→lv0 instant；`/project/p1/terminal`→lv0 pane=term；`/?settings=appearance` 保留现有深链语义（只断言 query 不被路由吃掉）。另有：后退逐层退出（lv0 →back→ lv1 →back→ lv2）；history 空时后退不动作。

**W4 定格帧**（`zoom-frames.spec.ts`，parity project）：
- 两侧（SSOT designSetup 直接调全局函数；App 走 `useM3xNav` 暴露在 `window.__m3xNav` 的调试句柄——固定装置专用，产品入口不挂）执行同一动作序列，`document.getAnimations().forEach(a => { a.pause(); a.currentTime = T })`，T ∈ {0, 180, 360, 540, 720}ms，逐帧比 `#canvas` 截图（`pixelDiffRatio ≤ 0.001`）。
- 四条序列：L2→L1（openProject）、L1→L0（openNode）、L0→L1（trail=1）、L1→L2（trail=2）。
- SSOT 侧注意：`openNode(PROJECTS[0].sessions[0], PROJECTS[0])`（非 instant）；两侧都在 `setSize` 之后、动画开始前注入 rng 种子对齐（harness 的 SEED 已做）。

- [ ] **Step 1 写失败测试**（nav.test.tsx 全部用例 + zoom-frames.spec.ts 骨架）。
- [ ] **Step 2 跑** → FAIL。
- [ ] **Step 3 实现** `useM3xNav` + `ZoomTrail`（trail DOM 按 SSOT L1462-1467 / L1494-1501：`.cv-top.trail` + `.trail-chip[data-trail]` + `#l1ProjName`/`#trailProj`/`#trailNode`）+ App 三层容器（`#l2` `#l1` `#l0` 空壳先立）+ vite 中间件。
- [ ] **Step 4 跑单测** → PASS；**Step 5 跑** `npx playwright test tests/design-parity/zoom-frames.spec.ts` → 20 帧（4 序列 × 5 帧）全过。
- [ ] **Step 6 Commit**: `feat(m3x): 缩放状态机与 URL 路由（W4 定格帧 4 序列 × 5 帧全过）`

---

### 任务 5：节点菜单、FAB Menu、新建会话（= §7.5 任务 3.4）

**Files:**
- Create: `src/m3x/shell/FabMenu.tsx`、`src/m3x/tests/nodeMenu.test.tsx`
- Modify: `src/m3x/shell/Node.tsx`（事件层）、`src/m3x/shell/World.tsx`（挂 FAB）、`src/m3x/fixture/states.tsx`（追加两个状态）、`tests/design-parity/states.ts`（追加两状态）

**Interfaces:**
- Consumes: 任务 1（`nextNodePlacement`、`saveLayout`）；任务 2 的 `Node`/`World` 回调 prop
- Produces:
  - `Node` 的事件语义（对照 `bindNode` L1938-1966）：click（`_moved` 或命中 `.node-more`/`.menu` 时忽略 → `onOpenNode`）；`dblclick` 仅 compact → 冒泡动作（`makeBubble` 第 8 期实现，本期回调占位 `onBubbleRequest`）；`.node-more` click（stopPropagation + 关其他 `[data-nodemenu].open` + toggle 自己 + aria-expanded 同步）；菜单项 `data-nact` 四动作回调 `onNodeMenuAction(nact, nodeVM)`。
  - `<FabMenu anchor="cv" | "dock" items={…} onAction(k: 'session' | 'project' | 'terminal') />` —— `.anchor > button.fab + .fabmenu`（DOM 对照 L1128-1135 与 `bindFab` L2283-2292：stopPropagation、互斥开合、click-outside 全关、aria-expanded）。
  - `newSessionNode` 移植（L2294-2312）：目标项目 = lv2 时取 `projects[0]`，否则当前项目；标题 `新会话 · 第 N 号`；`nextNodePlacement(len)`；真实会话经 `useProjectsState` 的 `registerOptimisticSession` 落库后插入 VM（L0 不在手canvas 时也要 `renderOrbit/renderL1` 的等价物——React 下即状态提升后自动重渲染）。
  - 重命名/删除走纯函数：从 `useSidebarController.ts` 抽 `renameSessionPure`/`deleteSessionPure`（签名 `(api, args) => Promise<Result>`，api 用现有 `api.renameSession`/`api.deleteSession`，逻辑分支照 L993-1027 / L802-835 抽取，原 hook 改为调用纯函数——行为层测试不动）。

- [ ] **Step 1 写失败测试**：菜单开合互斥（开 A 关 B）；click-outside 关 fabmenu；`data-nact` 四项 dispatch 正确回调；`nextNodePlacement` 在新建流程被调用且 `saveLayout` 收到新坐标；`renameSessionPure` 成功/失败两分支（假 api）；`deleteSessionPure` 成功后回调 `onSessionDelete`。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现**。**Step 4 跑** → PASS；`npx vitest run src/modules/sidebar` 确认既有行为层测试全绿。
- [ ] **Step 5 对账状态登记**：

```ts
// tests/design-parity/states.ts 追加。SSOT 无打开菜单的全局函数，两侧用同一段 interact 呈现展开态
// （与 l0.chat.menu-model 同款写法，states.ts 既有注释）。
{
  id: 'l2.node-menu', sizes: ['expanded', 'medium', 'compact'],
  root: '#world .node:first-of-type',   // 第一个节点的菜单
  interact: "const n=document.querySelector('#world .node'); n.querySelector('.node-more').setAttribute('aria-expanded','true'); n.querySelector('[data-nodemenu]').classList.add('open');",
},
{
  id: 'l2.fab-menu', sizes: ['expanded', 'medium', 'compact'],
  root: '#l2 .cv-fab',
  interact: "document.querySelector('#cvFab').setAttribute('aria-expanded','true'); document.querySelector('#cvFabMenu').classList.add('open');",
},
```
- [ ] **Step 6 跑** `npm run parity -- --grep 'l2\.(node-menu|fab-menu)'` → 全过。
- [ ] **Step 7 Commit**: `feat(m3x): 节点菜单、FAB Menu 与新建会话落位（重命名/删除抽纯函数）`

---

### 任务 6：L1 项目星座（= §7.5 任务 3.6）

**Files:**
- Create: `src/m3x/shell/ProjectLayer.tsx`、`src/m3x/tests/l1.test.tsx`
- Modify: `src/m3x/App.tsx`（`#l1` 内挂 `ProjectLayer`）、`src/m3x/fixture/states.tsx`、`tests/design-parity/states.ts`

**Interfaces:**
- Consumes: 任务 1 VM；任务 4 `useM3xNav`（`openNode`、`openTool`、level）
- Produces: `<ProjectLayer project={ConstellationVM} tools={ToolVM[]} level onOpenNode onOpenTool />` —— `#l1` 内 `.cv-top.trail` + `#l1Body`（`#l1Sess` 的 `.big-node` 家族 + 工具列 `#l1Tools` 的 `.tool-node`），DOM 逐元素等于 `renderL1()`（SSOT L2178-2208）+ 静态骨架 L1140-1158。`big-node` 三态 class（run/idle/attn）、`archived` 变体（C18 补稿已画，本期只留 class 钩子不实现交互）、`statuschip` 用 `StatusChip` 组件。

- [ ] **Step 1 写失败测试**：`renderToStaticMarkup` 与手抄期望 DOM 相等（去随机）；`big-node` click → `onOpenNode`；`tool-node` click → `onOpenTool(id)`；`.dashed` 仅 stats。
- [ ] **Step 2/3/4** FAIL → 实现 → PASS。
- [ ] **Step 5 对账状态**：

```ts
{
  id: 'l1.project', sizes: ['expanded', 'medium', 'compact'], root: '#l1',
  designSetup: 'openProject(PROJECTS[0]);',
},
```
- [ ] **Step 6 跑** `npm run parity -- --grep l1.project` → 全过（含 compact 单列，412 层的 L1 单列规则已在 s21/s22 切片里）。
- [ ] **Step 7 Commit**: `feat(m3x): L1 项目星座（对账三档全过）`

---

### 任务 7：L0 壳、dock 与键盘（= §7.5 任务 3.7）

**Files:**
- Create: `src/m3x/shell/ImmersiveLayer.tsx`、`src/m3x/shell/Dock.tsx`、`src/m3x/shell/keyboard.ts`、`src/m3x/tests/keyboard.test.tsx`
- Modify: `src/m3x/App.tsx`、`src/m3x/fixture/states.tsx`、`tests/design-parity/states.ts`

**Interfaces:**
- Consumes: 任务 4 `useM3xNav`（`setPane`、`pane`、`openTool`、`toCanvas`、level）
- Produces:
  - `<ImmersiveLayer pane onPaneChange level trail…>{六pane 空容器}</ImmersiveLayer>` —— `#l0`：`.cv-top.l0-top`（trail：`[data-trail="2"]`、`#trailProj[data-trail="1"]`、`#trailNode`）+ `.l0-panes` 六个 `.l0pane#pane-chat|term|files|git|board|stats`（空容器，DOM 对照 SSOT L1159-1174；`pane-cli` 随 C01 在第 6 期追加）。pane 显隐 `on` class 由 `setPane` 驱动。
  - `<Dock pane level onDock(k) />` —— `#dock`：5 钮 `data-dock=canvas|term|files|git|board` + `.anchor > #dockFab + #dockFabMenu`（DOM 对照 L1538-1552；`#dock` 默认 `display:none`，仅 compact flex——切片 css 已带）。高亮规则 `updateDock`（L2266-2272）原样：`canvas` 钮亮 ⟺ lv2；其余钮亮 ⟺ lv≠2 且 pane 匹配。
  - `installKeyboard(handlers)`（对照 L2857-2881 逐条）：⌘K/Ctrl+K → `handlers.onPalette`（第 7 期前的占位，preventDefault 照做）；Ctrl+Shift+Backquote → `onTermNew`；Ctrl+Shift+F → 仅 pane-term on 时 `onTermSearch`；Esc 链十条**顺序不可换**：menu.open → fabmenu.open → searchview.open → dialog-layer.open → tmSearch.show → indicator.show → bubbleMode → scrLogin.open → lv0（先回 L1 再回 L2）→ lv1。
- [ ] **Step 1 写失败测试**：Esc 链逐条命中（每条一个用例：构造前置态 → 按键 → 断言只有该层响应）；键位 preventDefault；dock 高亮随 level×pane 矩阵（2×6 全组合）；档位×层级矩阵（Review Focus 5：L0 中途切 expanded，dock 消失、pane 保持 on）。
- [ ] **Step 2/3/4** FAIL → 实现 → PASS。
- [ ] **Step 5 对账状态**：

```ts
{
  id: 'l0.shell', sizes: ['compact'], root: '#canvas',   // dock 仅 compact 可见；整画布比（含 trail 与 dock）
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  // 注意：此时 #pane-chat 还是空容器，两侧转录内容不同——W3 会因此全画布差异。
  // 处理：root 改 '#l0 .cv-top.l0-top'，dock 单独一个状态（见下）。
},
{
  id: 'l0.dock', sizes: ['compact'], root: '#dock',
  designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
},
```
（`l0.shell` 实际登记用 `root: '#l0 .cv-top.l0-top'`；上方整画布版本作废——转录未移植前不做 L0 全画布比对。）
- [ ] **Step 6 跑** `npm run parity -- --grep 'l0\.'` → 全过。
- [ ] **Step 7 Commit**: `feat(m3x): L0 壳、compact dock 与键盘链（Esc 十条按序）`

---

### 任务 8：空态（C24）+ 集成（= §7.5 任务 3.9 + 跨任务接线）

**Files:**
- Modify: `src/m3x/fixture/states.tsx`（追加 4 个 C24 状态）、`tests/design-parity/states.ts`（追加）、`src/m3x/App.tsx`（把任务 5 的菜单动作接到任务 4 引擎——若分批施工时未接）
- Create: `tests/reachability/shell.spec.ts`

**Interfaces:**
- Consumes: 补稿件 `design-X1-412-sup-01.html`（`designUrl`）的 4 个 C24 状态；任务 2/4/6/7 的一切
- Produces: `EmptyCanvas`（c24-l2）、`EmptySessions`（c24-l1）、`EmptySessionMissing`（c24-chat）、`EmptyTranscript`（c24-transcript）四个固定装置状态组件——DOM 逐元素等于补稿件对应标记（sup-01 内 `.sup-empty-canvas/.sup-empty-sess/.sup-empty-chat/.sup-empty-transcript` 及其内容；样式已在 `s22-sup.css`）。

**对账状态**（全部走补稿件，CP2 批准的事实源）：

```ts
import { SUP01_URL } from './harness';
{ id: 'c24-l2',         sizes: ['expanded', 'medium', 'compact'], root: '#canvas', designUrl: SUP01_URL, designSetup: "openSup('c24-l2');" },
{ id: 'c24-l1',         sizes: ['expanded', 'medium', 'compact'], root: '#canvas', designUrl: SUP01_URL, designSetup: "openSup('c24-l1');" },
{ id: 'c24-chat',       sizes: ['expanded', 'medium', 'compact'], root: '#canvas', designUrl: SUP01_URL, designSetup: "openSup('c24-chat');" },
{ id: 'c24-transcript', sizes: ['expanded', 'medium', 'compact'], root: '#canvas', designUrl: SUP01_URL, designSetup: "openSup('c24-transcript');" },
```
（整画布比对可行：这四个状态里两侧背后的内容都是空的。）

**可达性测试**（`tests/reachability/shell.spec.ts`，真实隔离后端，`npm run reachability`）：
- N01：打开 `/`（真实实例，0 项目）→ FAB 可见 → 开 FAB 菜单 → 三项在（新会话/新建项目/新终端）。
- 3.9 判据：0 项目时能走到"新建项目"（点击后出现向导入口或 snack 提示，向导本体第 7 期 C28）。
- 键盘路径：`/` → Tab 到 FAB → Enter 开菜单 → Esc 关 → 逐层语义正确（真实后端下 0 项目，画布层 Esc 无处可退，断言不抛错）。

- [ ] **Step 1 写失败测试**（4 个对账状态 + 可达性 spec）。
- [ ] **Step 2 跑** → FAIL。**Step 3 实现四个空态组件 + 接线**。**Step 4 跑** `npm run parity -- --grep c24`（12 用例）+ `npm run reachability` → 全过。
- [ ] **Step 5 Commit**: `feat(m3x): C24 四空态对账过补稿源，外壳可达性测试首入 reachability`

---

### 任务 9：收尾（= §7.5 任务 3.10，主会话原生执行）

- [ ] `npm run lint && npm run typecheck && npm test && npm run test:client && npm run design:check && npm run parity && npm run geometry && npm run reachability`。
- [ ] `git fetch origin && git rebase main` 后重跑。
- [ ] 结果写入 `X1-412-GATE-RECORD.md` 第 3 期行；计划 §7.5 第 3 期表勾选。
- [ ] **CP3**：请用户肉眼验收外壳（`npm run dev` 隔离实例 + 固定装置各状态 + 真实实例空画布），逐项确认或打回。

## Self-Review 记录

1. **Spec 覆盖**：§7.5 第 3 期表 3.1–3.10 逐项 → 任务 1/2/3/5/4/6/7/8/9 一一对应；3.3 星尘并入任务 2（同一 DOM 区域、同一随机序列约束）；3.4 的"重命名与删除保存逻辑抽纯函数"在任务 5；3.9 空态在任务 8。§4.3 五种 URL → 任务 4。§4.4 每条映射 → 任务 1。N01/N04/N12 验收 → 任务 2/5/1+5。判据里的"W5 四类发现为 0；200 会话时 L2 首帧 < 100ms" → 任务 3；"0 项目时能走到新建项目" → 任务 8。
2. **Step 扫描**：每步一个可检结果；实现步骤只给签名与 DOM 对照出处，组件体不写。
3. **类型一致**：`NodeVM/ConstellationVM/ToolVM/M3xRoute` 在任务 1/4 定义、后续任务只消费；`openSup`/`SUP01_URL` 与第 2 期已落地的 harness 一致。
4. **Review Focus**：随机序列（任务 2 黄金序列单测）、压力数据（任务 3）、动画中交互（任务 4 状态机单测裁定：720ms 内的新导航立即取消当前过渡并跳到目标——SSOT 的 zoomHide 有 30ms RM 分支，同款语义）、历史边界（任务 4 路由测试）、档位×层级（任务 7 矩阵）。
5. **比例**：计划 ≈ 300 行，对应约 15 个新文件、20+ 条对账用例——无组件体转录。

**需用户确认的裁定**（§7.6 规则 4）：
- ① 文案本期硬编码 zh-CN（SSOT 逐字），i18n 键位第 9 期成对补——与第 1 期 CanvasTopBar 先例一致；
- ② 开发期五个 §4.3 路径用 vite dev 中间件回落 m3x.html（生产路径第 10 期入口互换后天然成立）；
- ③ `l0.shell` 对账状态降为只比 L0 顶栏 + `l0.dock`（转录未移植前整画布必挂）；
- ④ 新建会话的目标项目在 L2 取 `projects[0]`（SSOT L2297 原样）。
