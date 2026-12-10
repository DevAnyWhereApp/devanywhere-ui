# X1-412 多车道执行纪律（2026-12-02 用户批准版；规则四于 2026-12-05 按二次崩溃取证结论改写；规则五、六于 2026-12-06 按预裁增补；规则七于 2026-12-10 按用户批准的施工加速增补）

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

## 规则五：预裁后的施工口径（2026-12-06 增补；决议原文见 GATE-RECORD「预裁落地」节）

> 2026-12-06 用户授权控制者把全部待裁项按倾向落定。以下是落定后对所有后续批次生效的口径；派单简报全文引用本文件时一并带上。

1. **「施工」= 接到产品、用真实数据可达**。对账通过（parity / geometry）只是其中一环。批次报告的完成声明分两栏写：对账数字、产品可达性证据（每项一条 reachability 用例；本期不接的写明归期）。只被固定装置引用的组件不算交付——第 5 期第二批补稿（C03–C16 的 12 个组件）就是这样漏掉的，根因在子计划（`plans/X1-412-phase-5.md` 任务 10 的补注），不在实现者。
2. **产品界面不显示假数据、假文案**。演示常量只进固定装置与演示模式；产品模式下拿不到的数据显示「—」或不渲染，不显示 SSOT 的演示样例（先例：DEV-007 演示桩绑定真实行为、DEV-012「演示」二字不是产品文案；CP5 议程⑰ 的 `/cost`、p6 草案 Q13 的「数值为示意」）。
3. **依赖方向**：`src/modules/**`（逻辑层）不得反向依赖新壳 `src/m3x/**`。既成的例外只此两个：`@/m3x/overlays/feedback`（统一反馈）与 `@/m3x/tools/terminal/xtermTheme`（xterm 派生主题）。要新增第三个，先改本条（写明模块与理由），不得先写代码；第 9 期把这两块纯逻辑挪到 `src/shared/` 之后，例外清单清空（CP5 议程⑱）。
4. **共享文件纪律**：动 `tests/design-parity/states.ts`、`src/m3x/shell/supState.ts`、补稿件、`src/m3x/App.tsx` 这类共享文件的批次，diff 里出现删除行必须在报告里逐行申报——那是合并冲突解错、覆盖他车道追加的典型信号。点名的 parity 回归清单 = 本批登记的状态 + 同文件里相邻的已登记状态族，写进派单简报。归一 / 包装的影响面按 `states.ts` 的 `root` 字段全枚举，不凭印象列举。
5. **遗留测试**：`src/m3x` 之外仍有 109 个遗留测试文件在用 `node:assert`（上游 fork 代码）。不在第 9 期测试整理批里的时候，不主动迁移，也不照抄那种写法；改到其中对 React 渲染结果做断言的行时，顺手换成 vitest 的 `expect`（规则四第 4 条）。迁移范围与不做的三件事见 GATE-RECORD「12-04 二次崩溃根因与修复落地」节的末行。
6. **接线批的边界**：产品接线只消费 `src/modules/**` 的既有导出。发现需要的 hook 出口不存在时，不自行改逻辑层——在报告里写 BLOCKED 交控制者，由控制者决定走第 9 期旧壳窗口还是专项授权。

## 规则六：环境与取证（2026-12-06 增补；均为当日实测）

1. **Node 版本**：机器重启后 shell 的默认 Node 是 v24。跑任何命令前先 `export PATH="$HOME/.nvm/versions/node/v22.22.0/bin:$PATH"`（`.nvmrc` 即 v22）；隔离用的 `env.sh` 不含 PATH，不会替你设。v24 下服务端 better-sqlite3 ABI 失配起不来，`playwright` 会命中 v24 的全局二进制。
2. **reachability 的启动方式**：`playwright.reachability.config.ts` 自带 webServer（`npm run dev`，`reuseExistingServer: true`，端口取 `VITE_PORT`），但 `npm run reachability` 不经 `gate:precheck`——起跑前先 `npm run gate:precheck` 查一遍（有 runner 在跑、浏览器车队泄漏、端口被占、内存不足都会拒绝）。手开浏览器用 `chromium.launch({ channel: 'chrome' })`，与测试同通道。
3. **取证落持久目录**：门禁日志、评审报告、诊断脚本与快照一律落执行工作区 `.superpowers/sdd/X1-412-REFACTOR-PLAN/`（不入库，已被 `.superpowers/sdd/.gitignore` 忽略）。`/tmp` 在 macOS 重启时清空（2026-12-06 两次重启实测，GATE-RECORD 里 7 处 `/tmp/wizrepro/…` 引用已成死链）。
4. **实验脚本也走包装器**：可能走到 `util.inspect` / `node:assert` 失败路径、或分配规模不确定的 node 脚本，一律 `GUARDED_TEST_TIMEOUT_S=120 npm run test:guard -- node <脚本>`。机器级看门狗只判定 vitest / Playwright 进程，裸 `node` 没有任何防线（2026-12-06 实测：一次 3.4GB 的失控）。只读写文件、不做序列化的小脚本不受此限。

## 规则七：并行分工与合并窗口（2026-12-10 用户批准；决议原文见 GATE-RECORD「12-10 控制者拍板与施工方式调整」节）

1. **一个控制者，同时最多两个实现代理。** 实现代理各占一个当天从 dev 切出的短命 worktree（`git worktree add .worktrees/lane-<名> -b lane/<名> dev`），按目录分工；评审代理不占实现槽、不跑 Playwright。worktree 里先 `export PATH` 到 v22，再 `HUSKY=0 npm ci`（依赖必须在 v22 下装）。
2. **两条队列。** 动设计稿 / 生成物 / 钉值的批次（补稿件、`design:extract`、`ssot-pin.json`）排成串行队列 S，同一时刻只有一个车道在做；其余产品接线批次走并行队列 P。队列的内容与顺序以 SSOT §4 为准。
3. **合并窗口按「行」开。** 小批并进 dev 前：实现代理跑任务级 vitest + 点名 parity + `lint` / `typecheck`，独立评审通过。一「行」全部并入后，控制者开一次窗口：点名 parity 的并集 + 全量 `reachability`（先 `npm run gate:precheck`）+ 推送 dev 等 CI。规则一里的「批次」自本条起读作「行」。
4. **CI 承担的门禁。** `test:client`、`geometry`、`design:check`、构建泄漏检查由 `.github/workflows/ci.yml` 的 `gate` 与 `geometry` 两个阻断作业承担，推 dev 触发。窗口通过 = 本机 reachability 全绿 + 点名 parity 全绿 + CI 两个作业绿。CI 红先分清是回归还是 CI 布置问题：布置问题当轮修，不把作业改成不阻断来过关。
5. **全量 parity** 只在三种时点跑：建基线；CP 闸门与最终验收；串行队列里一段重提取全部完成之后。连续多个重提取做完只跑一次，中途用点名 parity 把关。
6. **共享文件的合并纪律。** `App.tsx`、`supState.ts`、`DesignFixturePage.tsx`、`fixture/states.tsx`、`tests/design-parity/states.ts`、偏差表这些共享文件车道可以改，但每个 hunk 在报告里申报（规则五第 4 条）。控制者一次只合一个车道，合完立刻 `npm run typecheck` + 两侧车道的点名测试，再合下一个——依赖对象里的可选成员、解构参数按成员逐一取并集（12-05 丢 `openTerminal` 的先例）。台账（GATE-RECORD / SSOT）只由控制者在合并时写；车道把要落账的内容放进报告。
7. **worktree 卫生与并发纪律。** 车道当天并回 dev，并删除 worktree 与分支；车道分支不 push；不在车道里跑全量门禁。实现代理批内不起服务端；确需人工走通产品路径时用 `~/.devanywhere-wt-m3x-p5/env.sh`（3013 / 5175），与控制者的 3012 / 5174 错开，且同一时刻机器上只跑一个重活。不碰别人的未跟踪文件；`git add` 只加自己改的具体路径，add 前重查 `git status`。
8. **推送。** 合并窗口后由控制者推送 dev（用户 2026-12-10 批准，为的是触发 CI）；其他人、其他分支不 push。

## 附 B：背景（取证结论摘要）

- 停止根因：off-peak 票据到期 → 会话重置 → 同毫秒杀死全部在飞子代理，且终止事件投递失败（credentials-unavailable）→ 静默。同签名已复现两次（02:28:04、10:26:22）。
- 时长根因：时长 ≈ 轮数 × 单轮成本；轮数 ∝ 批次范围 × 验证循环。p5 批 6 四放大器叠加（批内全量 parity 61min→parked 38min、watcher 风暴耗 44% 轮次、五代理门禁争抢致 parity 9.5× 慢、批含任务 9 全部六子项 471 轮）。
- 健康基线：p6 批 5（39.2min/133 轮/0 后台调用）。
