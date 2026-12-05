# X1-412 多车道执行纪律（2026-12-02 用户批准版；规则四于 2026-12-05 按二次崩溃取证结论改写）

> 来源：2026-12-02 对 p5 批 6（2h37m/471 轮）的逐轮取证与用户批准的三项整改。本文是**控制者派单与代理执行的硬规则**，所有后续派单简报全文引用本文件；与各期子计划的 Global Constraints 并行生效，不改变子计划锁定的范围/来源/判据。

## 规则一：门禁归属分层

实现代理在批内**只跑**：

1. 任务级 vitest（本批新增/改动的测试文件 + 点名回归文件）；
2. grep parity（本批登记的状态，`--grep` 限定）；
3. `npm run lint` + `npm run typecheck`（廉价，接口破坏早暴露）；
4. 本批自有 spec（如本批交付的 reachability spec）。

实现代理**不跑**：全量 `test:client`、全量 `parity`、`geometry`、`design:check`（重全量门禁）。这些由**控制者在批次 commit 后的合并窗口串行执行**，数字回填 GATE-RECORD；评审代理**复用控制者的全量数字 + diff 真审 + 任务级抽验**，不重跑全量。

## 规则二：后台任务与 watcher 纪律

- 预计 ≤10 分钟的命令**前台直跑**（单次 Bash 工具限额内）。
- 确需后台的长任务：**最多发 1 个 watcher**，发完即让 turn 干净结束（park 等通知），**禁止**连发多条等价 watcher/`sleep N; grep` 轮询。
- 超过 10 分钟的门禁**不该在代理内出现**（规则一已把这类挪给控制者）；若发现自己在等一个 >10 分钟的后台任务，按规则一上报而不是轮询。

## 规则三：批次瘦身

- **一代理一任务**：一份派单简报只含 §7.5 表中的一行（或拆明的一行的一部分）。
- §7.5 的大任务（≥4 个子项，如原任务 9 型）拆成 2–3 批，每批独立 commit + 报告 + 评审。
- 派单简报须写**预计轮数**（粗估：每子项 ≈ 40 轮），超过 200 轮的派单视为违规拆批。

## 规则四：测试进程纪律与挂死处置（2026-12-03 立；2026-12-05 按二次崩溃的取证结论改写，用户批准；同日第 3 条按两次跨车道误杀的取证收紧——08:01、10:43）

> 背景：12-03 与 12-04 两次整机冻结是**同一个根因**——`assert.equal(<React 渲染的 DOM 节点>, null)` 失败时，Node 在**构造 `AssertionError` 的那一刻**就能把机器拖死，分两步，两步都不受 V8 堆顶约束。**第一步 inspect**：以 `depth: 1000` 检查 actual——Node 的 `util.inspect` 只把**当前路径上的环**标成 `[Circular]`，有向无环图里的共享对象每条到达路径各打印一遍；DOM 节点经 `__reactFiber$…`/`__reactProps$…` 进入交叉引用极多的 Fiber 图，输出随**路径数**增长（2026-12-05 实测：纯 Node 里 33 个对象的 16 层 DAG → 42.6 万行；React 渲染 20 个 span 的节点 → 10 万行 / 173ms，100 个 → 116 万行 / 135MB / 11.5s / 进程峰值 699MB，≥400 个 → 仅这一步就超过 1GB）。**第二步 diff**：对这份输出做 Myers diff（`myers_diff.js` 每个编辑层克隆一个 `Int32Array`），内存按行数平方增长且在堆外（纯 Node：1.6 万行 → 5983MB，同期 `heapUsed` ≈10MB）。`--max-old-space-size=4096` 与本机 Node v22 的默认值 4.05GB 相同，旧版本规则把它当作守卫是错的；vitest 的超时在同步循环里也不会触发。12-04 续跑代理 9 分钟内重跑同一挂死测试 7 次、清理命令全部静默失效，孤儿 worker 累计把整机压死。取证链见 GATE-RECORD「12-04 二次崩溃根因与修复落地」。

1. **测试命令一律经过包装器**：任务级用 `npm run test:client -- <文件…>` 或 `npm run test:guard -- npx vitest run <文件…>`；`parity` / `geometry` / `reachability` / `test` 脚本已内置包装器。包装器（`scripts/guarded-test.mjs`）把命令放进独立进程组，按 phys_footprint（默认 3072MB/进程、6144MB/组）与墙钟（默认 1800s；命令是 Playwright 时 5400s——全量 parity 需 45 分钟以上）设硬上限，越限 SIGKILL **整棵树**（含被 launchd 收养的孤儿 worker）并以**退出码 86** 结束；命令退出后仍存活的残留会被清扫。直接 `npx vitest …` 属于违规——它绕过了包装器（机器级看门狗会兜底，但那不是用来依赖的）。
2. **挂死处置（硬规则）**：同一测试挂死一次后**禁止原样重跑**。退出码 86 等同于挂死。处置路径：`-t` 单用例隔离 → 按第 5、6 条修测试 → 仍定位不了就报 BLOCKED 交控制者，不得继续消耗机器。击杀时会打印越限原因（`BREACH footprint | group | timeout`）：原因是 timeout 而输出显示用例在持续推进的，是墙钟对该 suite 太短（上限校准问题），交控制者处理——同样不要原样重跑。scratch 调试测试（`*.scratch.test.tsx`）commit 前必须删除。
3. **清理只杀自己的进程，按进程组并验证**：需要手动清理时，只杀**自己启动的**进程——起进程时记下 pid / 进程组号，清理时 `kill -9 -- -<PGID>` 杀**整个进程组/整棵树**。**「自己的进程」只认一种凭据：自己启动它时记下的 pid，以及沿 `ppid` 链能追到该 pid 的后代。用 `ps | grep`、`pgrep` 之类按模式找出来的 pid 不是凭据**——不能先匹配、再对匹配到的 pid `kill`：别的车道的 Playwright 起的同样是「带 playwright 临时 profile 的无头 Chrome」，它的可执行文件与 profile 路径里都没有工作树路径，模式限定不住（2026-12-05 10:43：一个起草代理把自己键验后「没收干净」的浏览器认错了，`kill -9` 掉的是控制者全量 parity 正在用的两个浏览器，两例被判失败后补跑；同日 08:01 另一个实现代理 `pkill -f "vite"` 杀掉了别车道的 Vite）。手开浏览器（Playwright 库脚本）的做法（2026-12-05 实测，Playwright 1.65.1）：启动前把 `process.env.TMPDIR` 设成 `/tmp/<本批唯一标记>`，Playwright 的临时 profile 就落在这个目录下，路径带着只有这一次启动才有的标记；启动后立刻用 `pgrep -P <自己的 node 进程 pid>`（此时恰有一个子进程，就是浏览器主进程；`pgrep` 退出码 1 表示没有匹配）把 pid 写进 `/tmp` 下自己的记录文件。清理时只认两种凭据：记录文件里的 pid 及其后代，或命令行里带自己标记的进程；动手前 `ps -o pid,ppid,lstart,command -p <pid>` 核对启动时间与命令行确是自己的那一次——**核不上就不杀，写进报告交控制者**。`browser.process()` 在这个版本的库客户端里不存在（实测 `undefined`），不要依赖它。确需按模式匹配时，模式必须带上**本工作树的路径**（如 `pkill -9 -f 'm3x-p7-settings/node_modules/.*vitest'`）把自己限定在自己的树内；**禁止 `vite`、`vitest`、`playwright`、`node` 这类裸名字的 `pkill -f`**——本机同时有多条车道在跑门禁，裸模式会杀掉别人正在服务运行的进程（08:01 那次使一轮门禁作废重跑）。kill 与验证命令**不许加 `2>/dev/null`**，杀完用 `ps` / `pgrep` 验证归零才算完成。`kill -9 $!` 只会杀 npx 外壳：vitest 主进程会被 launchd 收养，带着失控 worker 继续活着（12-04 事故现场）。
4. **组件测试禁用 `node:assert`（oxlint 强制）**：`src/m3x/tests/**/*.test.{ts,tsx}` 不得导入 `node:assert`。这不是风格偏好：`node:assert/strict` 的断言一旦失败，只要 actual/expected 是 React 渲染过的 DOM 节点（或含 Fiber 的对象），就会触发上面两步。统一用 vitest 的 `expect`——同一个探针节点上，`assert.equal(el, null)` 在 5.4s 内冲到 1737MB 被包装器击杀，而 `expect(el).toBeNull()` 与 `expect(el).toStrictEqual(<div>)` 分别以 91MB / 95MB 峰值在 3.5s 内正常报出失败（2026-12-05 A/B 对照；vitest 的失败格式化有深度上限、diff 是线性空间实现，且不深克隆 DOM 节点）。断言「元素不存在」写 `expect(el).toBeNull()`；需要 TypeScript 据此把变量收窄为非空的在场检查写 `if (!el) throw new Error('…')`（`node:assert` 的 `ok` 自带 `asserts` 收窄，vitest 的匹配器没有——迁移时 p5 车道 31 个类型错误全出在这里）。`src/m3x` 之外的遗留测试仍在用 `node:assert`（上游 fork 代码，未迁移）——它们只有包装器与机器级看门狗的进程级保护，**新写或改写测试时不要照抄那种写法**。
5. **裸 `dispatchEvent` 之后不要同步断言 DOM**：不经 `act` 的事件不会触发 React 重渲染，断言必然落在旧 DOM 上失败（12-04 的触发点就是这一条）。用 `fireEvent.keyDown(…)` / `userEvent`，或把派发包进 `act()`。
6. **不要相信日志尾部**：vitest 里的 console 输出经 IPC 异步转发，事件循环一卡就全部堵住——日志停在最后一行不代表执行停在那一行。需要在进程可能被杀时保住的数据，用同步写文件（如 `appendFileSync`），不要用 console。
7. **forbidden patterns**：禁止「观察并写入同一 DOM 状态」的实现（MutationObserver 观察 `data-sup` 类属性后回写同属性）；禁止无上限的 `waitFor` 重试内嵌深度序列化断言；调试探针（`[TEMP-PROBE]`、console 计数器）commit 前必须删除；不要对 React 渲染过的对象调用 `util.inspect`/`console.log` 时开大 `depth`——它就是上面第一步的元凶（默认 `console.log` 的 depth 是 2，安全）。
8. **看门狗是机器级的，不靠任何人盯**：launchd `dev.agentinfra.test-watchdog` 每 5 秒扫描一次，只判定 vitest / Playwright 工具进程及其后代——footprint 超 3072MB、非 watch 的 runner 存活超 30 分钟（Playwright 主进程 90 分钟）、或 Playwright 浏览器成孤儿超 2 分钟，即整树 SIGKILL 并记录到 `~/.devanywhere-test-watchdog/watchdog.log`。管理：`bash scripts/test-watchdog-install.sh status | pause | resume | uninstall`。代理无需自查内存，但**发现自己的一条测试命令跑超过 5 分钟没退出，应自行终止并走第 2 条**。

| 类型 | 判别 | 处理 |
|---|---|---|
| parked（等后台子任务） | 通知带 `parked`；output 在增长 | 等自行恢复，勿重派 |
| killed（会话重置波及） | metadata `status=stopped` + `output.txt` ≈31B 占位 + 无报告 + 产物未提交 | 控制者按续跑协议重派 |

**续跑协议**：新代理第一步核对磁盘产物（`git status` + 未跟踪文件）对照子计划/简报 → 缺口补齐 → 按规则一跑门禁 → commit（沿用原 message）→ 报告注明「接手续跑，门禁数字以本代理复跑为准」。

## 附 B：背景（取证结论摘要）

- 停止根因：off-peak 票据到期 → 会话重置 → 同毫秒杀死全部在飞子代理，且终止事件投递失败（credentials-unavailable）→ 静默。同签名已复现两次（02:28:04、10:26:22）。
- 时长根因：时长 ≈ 轮数 × 单轮成本；轮数 ∝ 批次范围 × 验证循环。p5 批 6 四放大器叠加（批内全量 parity 61min→parked 38min、watcher 风暴耗 44% 轮次、五代理门禁争抢致 parity 9.5× 慢、批含任务 9 全部六子项 471 轮）。
- 健康基线：p6 批 5（39.2min/133 轮/0 后台调用）。
