/// <reference types="node" />
// tests/design-parity/states.ts
import type { Size } from '../../src/m3x/shell/CanvasRoot';
import type { M3xTheme } from '../../src/m3x/theme';
import { SUP01_URL, SUP02_URL } from './harness';

export type Theme = M3xTheme;                      // 与 App 共用同一个类型（src/m3x/theme.ts）

export type ParityState = {
  id: string;
  sizes: ReadonlyArray<Size>;
  designSetup?: string;                    // 只在 SSOT 页面执行：调用它的状态驱动函数
  designUrl?: string;                      // 缺省 SSOT；补稿件状态（CP2 批准）指向它，如 SUP01_URL
  fixture?: Record<string, string>;        // 固定装置的初始参数
  interact?: string;                       // 两侧执行的同一串 DOM 操作
  root?: string;                           // 只比对的子树，缺省 '#canvas'
  exempt?: ReadonlyArray<string>;          // 偏差登记编号
  // W3（像素）在指定档位上明确挂起，并写明原因：只允许用于“比对根背后尚未移植的内容”
  // （顶栏是透明的，背后还没画的东西会透进裁剪区）。W1 / W2 在这些档位上照常判。
  w3Blocked?: Partial<Record<Size, string>>;
  // W1（骨架）/ W2（样式指纹）只遍历「实际渲染出来的元素」（display:none 与 visibility:hidden
  // 的子树、以及被它们罩住的后代跳过）。只给补稿件状态用：补稿件的 #canvas 静态后台带着全部
  // 演示 DOM（对话框 / 登录 / 向导 / 六面板 / 稿内 sprite，实测 3134 个元素），它们不渲染、
  // 不该参与比对——与 W3（只比画出来的像素）/ W5（只审可见元素）同口径。既有状态不传，
  // 逐元素比对的语义一个字不变。任务 8 裁定，报告「对账口径」一节有完整论证。
  visibleOnly?: boolean;
  // 本状态在全局 LAYOUT_METRIC_PROPS 之外追加跳过的 W2 属性。只用于「同文同字体、纯排版量化
  // 分叉」的证据成立场合（2026-12-06 B0 探针：ov.settings.about 的 about 卡标题/正文在两侧码点
  // 逐字相同、纯拉丁串 Range 宽度两侧全等（106.921875），中英混排串的文本推进宽差恰 2 个
  // LayoutUnit（225.171875 vs 225.203125）——设计页 ICB 1308（含稿架舞台）与产品 1280 的文字
  // 排版量化分叉，属 CI 以 LAYOUT_METRIC_PROPS 跳过 width 的同族字体度量噪音，与代码无关）。
  skip?: ReadonlyArray<string>;
};

export const STATES: ParityState[] = [
  {
    id: 'l2.topbar', sizes: ['expanded', 'medium', 'compact'], root: '#l2 .cv-top',
    // 顶栏背后渲染已移植的世界（固定装置里与 l2.world 同用 WorldState = 顶栏 + 星尘 + 世界）；
    // compact 的 W3 自任务 1 修复轮起不再挂起——修复轮实测四个主题差异均 0.000%（≤ 0.1% 门槛）。
  },
  {
    // 模型 chip + 展开的模型 / 推理力度菜单（SSOT L1311–1322）。
    // "展开"由两侧执行的同一段 interact 直接加 .open 来呈现，保证两侧在同一瞬间处于同一展开态——
    // .menu.open 的样式是设计稿自己定义的。（CP2 执行期核实：SSOT 的通用 anchor 绑定其实已能点 chip 开合，
    // 旧注"设计稿没有绑触发脚本"是误判，登记表 PROP-003 有更正；interact 仍用直接加 .open，避免依赖点击时序。）
    // w3Blocked.medium 已解除（任务 5.7 解除，2026-12-02 实测）：真实 comp-tools 两侧同构后
    // （固定装置 ModelMenuState 挂整条工具条，fixture/states.tsx ChatDemoComposer），模型 chip
    // 两侧横向位置一致，medium 档裁剪区一致。
    id: 'l0.chat.menu-model', sizes: ['expanded', 'medium', 'compact'], root: '.comp-tools .anchor:has(#modelChip)',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelector('#modelMenu').classList.add('open'); document.querySelector('#modelChip').setAttribute('aria-expanded', 'true');",
  },
  {
    // 删除确认对话框（SSOT L1671–1678）。只比 .dlg：遮罩是半透明的，它背后是尚未移植的画布内容。
    id: 'ov.confirm', sizes: ['expanded', 'medium', 'compact'], root: '#dlgConfirm .dlg',
    designSetup: "openDlg('#dlgConfirm');",
  },
  {
    // 新建 worktree 对话框（SSOT L1685–1698，第 7 期任务 1 的首个消费者）。固定装置先以 SSOT 直录的
    // 静态 WorktreeState 占位对账（§7.5 任务 7.3 落地 WorktreeDialog 真组件后接管）。只比 .dlg：
    // scrim 半透明，背后是画布内容（ov.confirm 同款口径）。
    id: 'ov.worktree', sizes: ['expanded', 'medium', 'compact'], root: '#dlgWorktree .dlg',
    designSetup: "openDlg('#dlgWorktree');",
  },
  {
    // Issue 详情对话框（SSOT L1702–1711，第 7 期任务 3）。设计侧是静态稿（#214 / Open / refactor /
    // 两评论已烙在标记里，openDlg 只摘层类）；App 侧 fixture 喂同值演示数据（states.tsx IssueState）。
    // 只比 .dlg：scrim 半透明，背后是画布内容（ov.confirm 同款口径）。
    id: 'ov.issue', sizes: ['expanded', 'medium', 'compact'], root: '#dlgIssue .dlg',
    designSetup: "openDlg('#dlgIssue');",
  },
  {
    // /cost 对话框（SSOT L1715–1726，任务 5.8）。同 ov.confirm 只比 .dlg（遮罩背后未移植）。
    // App 侧固定装置 CostState 直接挂 open（ConfirmState 同款：开态由 React 状态持有，
    // 不手写 class 冒充）。集成收口批（CP5 议程⑨）后：容器是 p5 chat/CostDialog 迁 DialogLayer
    // 的实现——产品开态归 useDialogs 的 'cost' 类（App：tokenChip/onShowCost → openDialog('cost')），
    // Esc 由 DialogLayer 在 capture 阶段先拦（键盘链④收不到），对账 DOM 与迁移前逐字符相同。
    id: 'ov.cost', sizes: ['expanded', 'medium', 'compact'], root: '#dlgCost .dlg',
    designSetup: "openDlg('#dlgCost');",
  },
  {
    // 星座世界（renderWorld 的移植）。init() 启动即 renderWorld（SSOT L2895-2896），harness 的
    // setSize 后两侧都停在 L2，无需 setup/interact；顶栏与星尘在根隔离后不计入（前者只为占住
    // #l2 的文档流，expanded 档 #world 的盒子从顶栏之下开始）。
    // medium 档 #world 本就 display:none（SSOT L206，让位轨道视图，两侧一致）：isolateRoot 对
    // 全隐藏的根回退整幅内容框，两侧都是全透明截图，W3 记 0。
    // DEV-030（C18 任务 8a）：星座头多 const-star / const-menu-anchor（项目菜单）——SSOT 基线的
    // 星座头没有这两个元素，App 按 sup-01（CP2 已批准的补稿）逐字补齐。root '#world' 同时含
    // 节点子树，DEV-031 的「归档」菜单项也在比对里——interact 在两侧把这两类元素归一到无
    //（SSOT 侧无匹配为 no-op；App 侧移除）——与 c24-l2 的轨道行归一同一既有做法，不改 SSOT、
    // 不改补稿件；新元素本身的 DOM 由 c18-node-menu / c18-l1 的新状态对账。
    id: 'l2.world', sizes: ['expanded', 'medium', 'compact'], root: '#world',
    interact: "document.querySelectorAll('#world .const-star,#world .const-menu-anchor,#world [data-nact=archive]').forEach(function(el){el.remove();});",
    exempt: ['DEV-030', 'DEV-031'],
  },
  {
    // 第一个节点的展开菜单（SSOT bindNode L1938-1966，任务 5）。SSOT 无打开菜单的全局函数，
    // 两侧用同一段 interact 呈现展开态（与 l0.chat.menu-model 同款写法，states.ts 既有注释）。
    // DEV-031（C18 任务 8a）：菜单多「归档」项（data-nact=archive，位置照 sup-01 在分隔线之上）——
    // interact 在两侧把该项归一到无（SSOT 侧 no-op），五动作本体由 c18-node-menu 状态对账。
    id: 'l2.node-menu', sizes: ['expanded', 'medium', 'compact'],
    root: '#world .node:first-of-type',   // 第一个节点的菜单
    interact: "const n=document.querySelector('#world .node'); n.querySelector('.node-more').setAttribute('aria-expanded','true'); n.querySelector('[data-nodemenu]').classList.add('open'); document.querySelectorAll('#world [data-nact=archive]').forEach(function(el){el.remove();});",
    exempt: ['DEV-031'],
  },
  {
    // FAB Menu 展开（SSOT L1128-1135 + bindFab L2283-2292，任务 5）。同上：interact 直接开。
    // compact 档 .cv-fab 本就 display:none（s21-x1r412.css：dock 已含 FAB，手机不重复），
    // 与 l2.world @ medium 同款——isolateRoot 回退整幅内容框，两侧全透明截图，W3 记 0。
    id: 'l2.fab-menu', sizes: ['expanded', 'medium', 'compact'],
    root: '#l2 .cv-fab',
    interact: "document.querySelector('#cvFab').setAttribute('aria-expanded','true'); document.querySelector('#cvFabMenu').classList.add('open');",
  },
  {
    // L1 项目星座（renderL1 L2178-2208 + 静态骨架 L1140-1158，任务 6）。designSetup 调 SSOT 的
    // openProject；App 一侧（补充说明 §1.6）由固定装置挂载后经任务 4 的导航引擎走到
    // 「openProject 之后」的稳定态（#l1.show / #world.zfocus / data-level=1 / trail 项目名已填），
    // 不手写 class 冒充。compact 单列规则已在 s21-x1r412.css 的切片里，两侧共用。
    id: 'l1.project', sizes: ['expanded', 'medium', 'compact'], root: '#l1',
    designSetup: 'openProject(PROJECTS[0]);',
  },
  {
    // L0 壳的顶栏（SSOT L1161-1173，任务 7）。只比顶栏这一条：.l0-panes 里的转录与工具面还没移植
    // （第 5 / 6 期），整画布比对两侧内容必然不等——dock 单独一个状态（见下）。
    // App 一侧（补充说明 §1.5）由固定装置挂载后经导航引擎走到「openNode(…, instant) 之后」的稳定态
    // （#l0.show / data-level="0" / trail 三个名字已填），不手写 class 冒充；dock 仅 compact 可见。
    // DEV-012（已批准的 SSOT 修订，文案待回写 SSOT）：#bubbleDemoBtn 在产品里是「缩为气泡」。
    // interact 在两侧把该按钮的文本节点归一到产品文案再比对（同 l2.node-menu 用 interact 呈现展开态
    // 的既有做法）——替换的是 SSOT 侧的文本，App 侧同值替换为 no-op。
    id: 'l0.shell', sizes: ['compact'], root: '#l0 .cv-top.l0-top',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡';",
    exempt: ['DEV-012'],
  },
  {
    // Compact 浮动工具 dock（SSOT L1538-1552，任务 7）：五钮 + .anchor（#dockFab + #dockFabMenu）。
    // 高亮由 updateDock（L2266-2272）驱动——openNode instant 之后 lv0 / pane=chat，五钮全灭，两侧一致；
    // SSOT 静态骨架里 term 钮的 .on 是作者快照，JS 一跑即被 updateDock 覆盖，不参与比对。
    id: 'l0.dock', sizes: ['compact'], root: '#dock',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  },
  // ---------------- 补稿件 C24 四空态（任务 8；事实源 = design-X1-412-sup-01，CP2 批准） ----------------
  // 整画布比对（root '#canvas'）：这四个状态里两侧实际显示的内容都只有空态卡片所在的层——设计侧
  // 由 data-sup 的 CSS 规则隐藏其余内容，App 侧由成立条件（0 项目 / 0 会话 / 缺失会话 / 0 条消息）
  // 自然为空。W1/W2 用 visibleOnly：设计侧 #canvas 的静态演示后台（对话框/登录/向导/六面板/稿内
  // sprite，不渲染）不参与比对，与 W3/W5 的「只比实际显示」同口径（报告「对账口径」一节）。
  // App 一侧由固定装置用导航引擎走到对应层级并让成立条件为真（补充说明 §1.3），data-sup 由
  // App 的 useSupState 如实设置（补充说明 §1.1 裁定 1，登记表 PROP-007）。
  {
    // c24-l2 的两处归一（两侧执行同一段 interact，App 侧同为 no-op / 同值——与 l0.shell 的
    // bubbleDemoBtn 文案归一同一既有做法）：
    // ① 轨道条 chip 与轨道视图的演示行：sup-01 的轨道内容（3 枚 crail-chip + #orbitRow 里 3 个
    //    .orbit-proj 演示行）是页面加载时的演示快照，c24-l2 的 CSS 只隐藏了 #world>.constellation，
    //    没清轨道——与「0 项目」自相矛盾（与补稿状态自己在 c24-l1 修掉的数量筛选条同类）。
    //    产品 0 项目 = 0 chip、0 行；interact 在两侧把轨道归一到空（不改补稿件，登记进报告）。
    // ② spring tokens 与 dock 触控补丁由 harness 的 sup 分支补装（SSOT 运行时同源），不在这里。
    id: 'c24-l2', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c24-l2');", visibleOnly: true,
    interact: "document.querySelectorAll('#constRail .crail-chip,#orbitRow .orbit-proj').forEach(function(el){el.remove();});",
  },
  {
    // c24-l1 的一处归一：sup-01 静态标记给 #l1 留着手摆的 transform-origin（8% 27.7359%），
    // openSup 只切类不动它；产品的 openProject 走引擎的 zoomShow(50,40)。过渡结束后 transform
    // 已归零，origin 只进骨架 / 指纹。interact 在设计侧把它归一到产品的 50% 40%，App 侧同值 no-op。
    id: 'c24-l1', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c24-l1');", visibleOnly: true,
    interact: "document.getElementById('l1').style.transformOrigin='50% 40%';",
  },
  {
    // c24-chat 的演示：固定装置的星座列表带演示会话（trail 三个名字与设计侧一致），data-sup 由
    // URL 声明的状态名设置（引擎对「会话不存在」的既定口径是维持 L2——报告「裁定」一节）。
    // interact 归四处（两侧同段执行，App 侧同值/同目标为 no-op 或终值）：① bubbleDemoBtn 文案
    // （DEV-012，同 l0.shell）；② #l0 的 transform-origin——产品的 openNode 按节点位置算 origin
    // （zoomShow），sup-01 的 #l0 静态标记没有内联 origin（CSS 默认 50% 50%），过渡结束后
    // transform 已归零、origin 只进骨架/指纹，两侧归一到 50% 50%；③ .comp-tools 的基线漂移——
    // sup-01 把这条 SSOT 基线规则改成了 overflow-x:auto;scrollbar-width:none（它的注释自称
    // 「其余 CSS 从 SSOT 原样切出」，这条是例外，未经 §5.2 协议），产品切片走 SSOT。两侧注入
    // SSOT 的规则值归一（产品侧注入同值 = no-op），不改补稿件、不改切片；④ .c14-input-anchor
    // 解包归一（批 10d 评审跟进 P1-1 追加，DEV-014「补稿基线漂移经 interact 归一回基线」同口径，
    // 登记进 lane5-report-batch10d.md「评审跟进 commit」节）——sup-01 的 inputcard 自批 10d 起
    // 包进常显 .c14-input-anchor 容器（C14 两弹层的定位锚，无 data-sup 门控），本状态整画布对账
    // （root #canvas + visibleOnly、composer 可见）会看到这层而产品 Composer 没有（comp-top +
    // inputcard 直挂）；同段 interact 把设计侧解包回批 10d 之前的基线树（App 侧无该元素，
    // guard no-op）；C14 产品接线批把 anchor 落进产品 Composer 后本条可撤。
    id: 'c24-chat', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c24-chat');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st); var a=document.querySelector('.c14-input-anchor'); if(a&&a.parentNode){var pa=a.parentNode; while(a.firstChild)pa.insertBefore(a.firstChild,a); pa.removeChild(a);}",
    exempt: ['DEV-012'],
  },
  {
    // 同 c24-chat：bubbleDemoBtn 文案（DEV-012）、#l0 transform-origin、.comp-tools 基线漂移归一、
    // .c14-input-anchor 解包（批 10d 评审跟进 P1-1，见 c24-chat 注释④）。
    id: 'c24-transcript', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c24-transcript');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st); var a=document.querySelector('.c14-input-anchor'); if(a&&a.parentNode){var pa=a.parentNode; while(a.firstChild)pa.insertBefore(a.firstChild,a); pa.removeChild(a);}",
    exempt: ['DEV-012'],
  },
  {
    // C01 CLI 会话面（任务 2，sup-01 L1767-1781）：L1 工具格末位多一个 CLI 节点、L0 切到 CLI 面、
    // trail 末段换成 CLI。固定装置与 c24-chat 同款：星座只留第一个项目与它的第一个会话（trail 名字
    // 与设计一致），data-sup 由 URL 声明的状态名 override，#pane-cli.on 由 nav.setPane('cli') 写
    // （设计侧 = openSup 的 $$('.l0pane') 切换）；两处 sup 前台元素（工具节点 / trailNodeCli）在
    // App 侧由 supCli prop 随 data-sup 一同门控（[data-sup] .sup 基线规则在无 data-sup 时不生效，
    // 纯 CSS 门控会在 l0.* 等无属性状态漏出——React 侧一并门控，jsdom 断言见 cliPane.test）。
    // interact 归一三处（两侧同段执行，App 侧同值/同目标为 no-op 或终值）：
    // ① bubbleDemoBtn 文案（DEV-012，同 c24-chat）；② #l0 的 transform-origin——产品 openNode 按节点
    // 位置算 origin，sup-01 静态标记没有内联 origin，两侧归一到 50% 50%（c24-chat 同款）；
    // ③ 设计侧 #pane-cli 的 .sup 门控类——sup-01 静态标记带 .sup（[data-sup] .sup 基线隐藏用），
    // App 的 pane-cli 按子计划字面 <section class="l0pane" id="pane-cli"/> 不带该类（React paneClass
    // 只写 l0pane/on）；c01-cli 的放出规则 #pane-cli.on 不依赖 .sup，摘除是显示中性的类名归一，
    // App 侧无该类为 no-op。
    id: 'c01-cli', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c01-cli');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; document.getElementById('pane-cli').classList.remove('sup');",
    exempt: ['DEV-012'],
  },
  {
    // Medium 轨道视图 + 详情面板（renderOrbit L2103-2132 / orbitDetail L2133-2145，任务 4.1）。
    // #orbit 仅 medium 显示（s03 切片），expanded/compact 两侧一致 display:none → isolateRoot
    // 全透明回退、W3 记 0（l2.world@medium 同款口径），只登记 medium 避免整幅透明的无效用例。
    // renderOrbit 在 SSOT init() 已跑（L2898），#orbitRow 两侧同源；详情态由两侧同一段 interact
    // 点第一个 orb-node 呈现——App 侧走真实 click → OrbitView 内部 state，不手写 class 冒充
    // （l1.project「走引擎」同一纪律）；panein 过渡由 freeze 的 getAnimations().finish() 推到终态。
    id: 'l2.orbit-detail', sizes: ['medium'], root: '#orbit',
    interact: "document.querySelector('#orbitRow [data-orb]').click();",
  },
  {
    // Expanded 预览环（prShowFor/prLoop/prMove/prHide L2064-2101，任务 4.2）。仅 expanded：
    // prShowFor 档位守卫（L2066），compact 另有 s20 切片 display:none!important 兜底。
    // interact 两侧同段执行（Review Focus 1）：mouseenter 呈现 show 态 + mousemove 定目标 +
    // left/top 同值归一 + 就地取消 pending rAF——prLoop 冻不住（getAnimations 只冻 CSS 过渡），
    // 两侧帧数不同落点必不同；与 c24-l2 轨道行归一同一既有做法，App 侧同值写入为等值写。
    // CSS 过渡（scale/opacity）由 freeze 的 getAnimations().finish() 推到终态。
    id: 'l2.preview-ring', sizes: ['expanded'], root: '#previewRing',
    interact: "const n=document.querySelector('#world .node'); const l2=document.getElementById('l2'); n.dispatchEvent(new MouseEvent('mouseenter')); l2.dispatchEvent(new MouseEvent('mousemove',{clientX:l2.getBoundingClientRect().left+300,clientY:l2.getBoundingClientRect().top+200})); const pr=document.getElementById('previewRing'); pr.style.left='300px'; pr.style.top='200px'; for(let i=requestAnimationFrame(function(){});i>0;i--)cancelAnimationFrame(i);",
  },
  {
    // C30 会话重命名对话框（补稿件 sup-02 L544-555 的 #dlgRename，CP4 批准 2026-11-30；CP4 裁定③
    // 后半句 = App 侧接线，RenameDialog.tsx 逐属性对齐）。只比 .dlg（ov.confirm 口径）：遮罩半透明，
    // 它背后是尚未移植/演示的内容；visibleOnly 与其余补稿状态同口径。root 取 sup-states.spec 锁定的
    // 特征选择器（'#dlgRename .dlg'）。App 一侧由固定装置 RenameState 开态直出，预填值 = CP4 确认的
    // 那份演示标题；设计侧由 openSup 切到 c30-rename（数据属性 + 对话框开态）。
    // designSetup 里补装「sup-02 整合时缺掉的切片原文」（只进设计页；designSetup 不在 App 侧执行，
    // App 固定装置由产品切片提供同款规则，同值即 no-op——c24-chat 的 .comp-tools 归一、harness sup
    // 分支的 spring tokens / dock 补丁同一既有做法，不改补稿件）：
    // ① SSOT L72 的 body 规则（sup-01 L69 同文）：font-family/color/-webkit-font-smoothing 的继承源。
    //    sup-02 只有 html,body{height:100%}，没有这条——对话框落到浏览器默认 Times/黑字，W2 必挂。
    // ② SSOT L118-120「舞台与设备画框」的 #canvas 三条：sup-02 只带 s01/s02/s06/s15 四个切片，没带
//    这段——#canvas 无宽高、dialog-layer 锚视口，V-02 内容框 1280/760/394 不成立（略去与内容框
//    无关的 4 个稿装/等值属性：box-shadow、transition、background、color——末者与 body 同值继承等价）。
    // ③ s21 L107 / L113 的 compact 对话框两条（.dialog-layer{padding:0}、.dlg:not(.wide) 宽/高/圆角）：
    //    sup-02 页头自称「compact 档自适应由 s21 既有规则提供」但切片清单没有 s21，不注入则 compact
    //    档 .dlg 与产品（有 s21）必不等。
    // 注意：sup-02 整文件 sha256 被 generated/manifest.json 钉死（extract.mjs），补稿件本体不可就地
    // 修改，只能在对账侧注入；设计侧补块随下次 §5.2 修订回写 sup-02（本条裁定供独立评审核查）。
    id: 'c30-rename', sizes: ['expanded', 'medium', 'compact'], root: '#dlgRename .dlg',
    designUrl: SUP02_URL,
    designSetup: "openSup('c30-rename'); const st=document.createElement('style'); st.textContent='body{font-family:var(--font-ui);background:#1d1a17;color:var(--on-surface);display:flex;flex-direction:column;height:100dvh;overflow:hidden;-webkit-font-smoothing:antialiased}#canvas{--frame-r:16px;--cw:min(1280px,100%);position:relative;width:var(--cw);height:100%;overflow:hidden;border-radius:var(--frame-r)}#canvas[data-size=\"medium\"]{--cw:min(760px,100%)}#canvas[data-size=\"compact\"]{--cw:min(412px,100%);--frame-r:40px;border:9px solid #14100d}#canvas[data-size=\"compact\"] .dialog-layer{padding:0}#canvas[data-size=\"compact\"] .dlg:not(.wide){width:calc(100% - 28px);max-height:calc(100% - 40px);border-radius:var(--sh-xl)}'; document.head.appendChild(st);",
    visibleOnly: true,
  },
  // ---------------- 第 5 期转录行（任务 5.2）：SSOT 演示转录 L1181–1253 经真实渲染路径 ----------------
  // App 一侧由固定装置经导航引擎走到「openNode(…, instant) 之后」的稳定态（l0.shell 同款），
  // #pane-chat 挂真实 ChatPane（chatDemo 数据）。对账证明的是渲染路径：msg-user / .md /
  // msg-actions / 工具卡全部由组件在真实管线下产出 SSOT 的 DOM（不等的残留登记 interact 归一）。
  {
    id: 'l0.chat', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
  },
  {
    // hover 瞬态（Review Focus 5）：.u-actions / .msg-actions 两侧用同一段 interact 定格
    // （强制 opacity 1，同 l2.node-menu 用 interact 呈现展开态的既有做法）。
    id: 'l0.chat.hover-actions', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelectorAll('.u-actions,.msg-actions').forEach(function(a){a.style.opacity='1';});",
  },
  {
    // 复制反馈（裁定①）：SSOT 侧「已复制」反馈是 snack（ov.snackbar 第 7 期才建，不在 #transcript
    // 根内）；App 侧 copied 态按钮的反馈驱动随任务 5.8 收口——本期两侧各自定格自己的反馈、只比
    // #transcript 根。interact 的反馈段（同串两侧执行）：真点第一枚 data-copy=md（App 侧经
    // MsgActions 的 copied 态驱动、SSOT 侧出 snack）；随后把按钮的 copied 形态（title/aria 文案
    // = SSOT snack 文案逐字、icon use href=#i-check）两侧归一到同值——App 侧 copied 已发时是
    // 同值 no-op，剪贴板不可写时兜底归一（thinking 态的钉帧同款做法）。
    id: 'l0.chat.copied', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelectorAll('.u-actions,.msg-actions').forEach(function(a){a.style.opacity='1';}); document.querySelector('[data-copy=\"md\"]').click(); var b=document.querySelector('[data-copy=\"md\"]'); b.setAttribute('title','已复制 Markdown'); b.setAttribute('aria-label','已复制 Markdown'); var u=b.querySelector('use'); if(u)u.setAttribute('href','#i-check');",
  },
  {
    // C02 空会话的模型 / Provider 选择器（补稿 CP2 批准；任务 5.2 的入口结构）。visibleOnly +
    // 整画布 + 归一集同 c24-chat 既有状态（DEV-012 文案 / #l0 origin / .comp-tools 基线），任务 9
    // 接线后复核；.c14-input-anchor 解包（批 10d 评审跟进 P1-1，见 c24-chat 注释④）。
    id: 'c02-picker', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c02-picker');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st); var a=document.querySelector('.c14-input-anchor'); if(a&&a.parentNode){var pa=a.parentNode; while(a.firstChild)pa.insertBefore(a.firstChild,a); pa.removeChild(a);}",
    exempt: ['DEV-012'],
  },
  {
    // 工具卡开合（任务 5.3）：两侧同段 interact 点第一个卡的 tc-head——SSOT 的通用 data-toggle
    // 绑定（bindTranscript L2426–2431）已能开（PROP-003 同款核实），App 侧 MsgAi 的 class-即-状态
    // 点按同语义。固定装置同一份 chatDemo（DesignFixturePage 的 ChatState 登记），呈现第一个
    // Read 卡的 tc-body（tc-cmd + tc-out）与 chev 旋转。
    id: 'l0.chat.tool-open', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelector('#transcript .toolcard .tc-head').click();",
  },
  // ---------------- 第 5 期权限卡与 C10 两面板（任务 5.4） ----------------
  {
    // 权限横幅（SSOT #permPending L1263–1273）。设计侧 designSetup 调全局 showPerm()（L2505：
    // display:block + pop class）呈现；App 侧无 interact——固定装置的 ChatPermState 直接挂出
    // 同构 comp-top（PermCard visible + pop，其余 comp-top 孩子照 C24DemoComposer 逐字保留）。
    // W1 对 .comp-top 全子树（含隐藏元素与内联样式）逐元素比对。
    id: 'l0.chat.perm', sizes: ['expanded', 'medium', 'compact'], root: '.comp-top',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true); showPerm();',
  },
  {
    // C10 两面板（补稿 CP2 批准）。visibleOnly + 整画布 + 归一集同 c02-picker 既有状态：
    // DEV-012 文案 / #l0 origin / .comp-tools 基线。子计划 Step 5 片段未写归一集，但整画布
    // 对账的 L0 壳与 c02-picker 同构（bubbleDemoBtn 文案与 #l0 内联 origin 不归一必红），
    // 照既有口径补，登记进报告「超出计划字面」。面板 .sup 常挂于 #pane-chat（composer 之前），
    // 可见性由 data-sup 切片规则决定（App 侧 override 设同名属性，sup-01 同机制）。
    // interact 末尾的 transcriptDefault 解包归一（批 10b 追加，两侧同段）：sup-01 的默认转录
    // 自批 10b 起包进 #transcriptDefault.tx-default 容器（C05/C06 隐藏规则的载体）——整画布
    // 对账会看到这个新容器而 App 侧 ChatPane 转录没有；同段 interact 把设计侧解包回本批之前
    // 的基线树（App 侧无该元素，guard no-op），c10 的 W1/W2/W3 与批 10a 全量基线完全一致
    // （DEV-014「补稿基线漂移经 interact 归一回基线」同口径，登记进 lane5-report-batch10b.md）。
    id: 'c10-question', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c10-question');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st); var w=document.getElementById('transcriptDefault'); if(w&&w.parentNode){var tr=w.parentNode; while(w.firstChild)tr.insertBefore(w.firstChild,w); tr.removeChild(w);}",
    exempt: ['DEV-012'],
  },
  {
    // 同 c10-question。
    id: 'c10-elicitation', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c10-elicitation');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st); var w=document.getElementById('transcriptDefault'); if(w&&w.parentNode){var tr=w.parentNode; while(w.firstChild)tr.insertBefore(w.firstChild,w); tr.removeChild(w);}",
    exempt: ['DEV-012'],
  },
  // ---------------- 第 5 期排队/转向/附件/定时（任务 5.5）：瞬态一律两侧同段 interact 定格（Review Focus 5） ----------------
  // App 一侧的 comp-top 支架照 l0.chat.perm 的先例（PermDemoComposer 同款：隐藏孩子进 W1 骨架必须
  // 逐字在场），见 fixture/states.tsx 的 ChatQueueState。四个瞬态（.show / steer-card / 内联 display /
  // .menu.open）都由两侧执行的同一段 interact 呈现，不手写 class 冒充稳定态（l2.node-menu 同款）。
  {
    // 排队卡（SSOT L1262 + L2494/L2533 的 .show class-即-状态）：interact 两侧同段加 .show。
    id: 'l0.chat.queue', root: '.comp-top', sizes: ['expanded', 'medium', 'compact'],
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelector('#qcard').classList.add('show');",
  },
  {
    // 转向卡（SSOT L2540–2545 的 qSteer handler：摘 qcard.show + 往 #steerArea 注入 .steer-card）：
    // 两侧同段真实 click——设计侧走 SSOT 既有 handler，App 侧走 QueueCard 的 onSteer 回调（组件零
    // 内部状态，由 fixture 本地 state 渲染 SteerCard）。设计侧 handler 的 1.5s 读达改写与 3.4s 淡出
    // 定时器在 harness freeze 里被清（App 侧接线无定时器），两侧停在 qc-msg='发送中…' 的同刻稳定态。
    // 批 4 评审 P3-2（墙钟裕量加固）：interact 末尾在同一次同步求值里清扫定时器（freeze 的同一
    // 枚举惯用法）并把 qc-msg 钉回「发送中…」——interact 与 freeze 之间的墙钟一旦超过 1.5s，
    // 设计侧的改写定时器已把文案换掉而 freeze 还没跑；清扫+钉回让设计侧在同刻稳定态免疫墙钟。
    id: 'l0.chat.steer', root: '.comp-top', sizes: ['expanded', 'medium', 'compact'],
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelector('#qSteer').click(); for(var i=window.setTimeout(function(){},0);i>0;i--)clearTimeout(i); var q=document.querySelector('#steerArea .steer-card .qc-msg'); if(q)q.textContent='发送中…';",
  },
  {
    // 附件行（SSOT L1276 + L2552 的内联 display:flex）：interact 两侧同段置 display。
    id: 'l0.chat.attach', root: '.comp-top', sizes: ['expanded', 'medium', 'compact'],
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.getElementById('attRow').style.display='flex';",
  },
  {
    // 定时菜单（SSOT L1287–1291；菜单本体随任务 5.7 的 splitbtn，本态只钉四档 mi 的数据语义）：
    // 两侧同段开 .open + aria-expanded——menu-model 既有写法（states.ts 头部注释同款）。菜单本体在
    // 固定装置的 ChatQueueState 里逐字在场（C24DemoComposer 的 splitbtn 段同款，SCHEDULE_CHOICES 数据）。
    id: 'l0.chat.menu-sched', root: '.comp-tools .anchor:has(#sbArrow)', sizes: ['expanded', 'medium', 'compact'],
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelector('#sbArrow').setAttribute('aria-expanded','true'); document.querySelector('#schedMenu').classList.add('open');",
  },
  // ---------------- 第 5 期 Composer 全套（任务 5.7）：斜杠 / 权限两菜单（同 menu-model 既有写法） ----------------
  // 两侧同段 interact 呈现展开态；App 侧的菜单本体在真实 Composer（fixture ChatState）里。
  {
    // 斜杠命令菜单（SSOT L1296–1311：btnSlash + slashMenu 12 项）。
    id: 'l0.chat.menu-slash', root: '.comp-tools .anchor:has(#btnSlash)', sizes: ['expanded', 'medium', 'compact'],
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelector('#btnSlash').setAttribute('aria-expanded','true'); document.querySelector('#slashMenu').classList.add('open');",
  },
  {
    // 权限模式菜单（SSOT L1329–1336：permChip + permMenu data-mode 四项）。
    id: 'l0.chat.menu-perm', root: '.comp-tools .anchor:has(#permChip)', sizes: ['expanded', 'medium', 'compact'],
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelector('#permChip').setAttribute('aria-expanded','true'); document.querySelector('#permMenu').classList.add('open');",
  },
  // ---------------- 第 5 期思考指示器（任务 5.6）：morph 是 rAF 驱动的 JS 循环，不在
  // document.getAnimations() 里——两侧同串地把 path 钉在 morphMount 的静态菱形（同 morph.test 的
  // 移植算法），计时文本钉 0s；shimmer（CSS 无限动画）由 harness freeze 定格 0 相位。逐相位定格
  // （t ∈ {0,¼,½,¾,1}×460ms）在 thinking-frames.spec.ts（W4 定格帧判据）。App 侧无循环/无表可停：
  // 同段 interact 里的 clearInterval 与 M.running 在 App 侧是 no-op（同值归一，DEV-012 同款做法）。
  {
    id: 'l0.chat.thinking', root: '#indicator', sizes: ['expanded', 'medium', 'compact'],
    designSetup: "openNode(PROJECTS[0].sessions[0], PROJECTS[0], true); indStart('正在思考…');",
    interact: "window.M&&(window.M.running=false); window.ind&&window.ind.timer&&clearInterval(window.ind.timer); var ti=document.getElementById('indTime'); ti.textContent='0s'; var pp=document.querySelector('#indicator .morph-ind path'); pp.setAttribute('d','M12 2.6 21.4 12 12 21.4 2.6 12Z');",
  },
  // ---------------- 第二批补稿（一）（批 10a；批准草案 C03/C04 段 2026-12-04 整体批准，sup-01 迁入段为事实源） ----------------
  // 对话框态：root 取各 .dlg（遮罩与背后的设计侧 L0 演示转录 / App 侧空层不比；ov.confirm/ov.cost 同口径）。
  // visibleOnly：.dlg 内的两状态分支（display:none 的另一半）不参与比对（任务 8 既有口径）。
  // App 侧：固定装置常挂 ModelLibrarySup / CommandResultSup（组件零开合状态，DOM 两分支同挂），
  // data-sup 走 URL 声明的状态名 override（c02-picker/c10-* 同款）。无 interact：比对根内没有需要
  // 归一的元素（c02-picker 那套整画布归一集——bubbleDemoBtn/#l0 origin/.comp-tools——都不在 .dlg 里）。
  {
    // C03 常规态：添加表单 + 行内删确认 + 内置只读（ml-mode-add / ml-only-off / ml-builtins-list / ml-custom-row-confirm）。
    id: 'c03-modellib', sizes: ['expanded', 'medium', 'compact'], root: '#dlgModelLib .dlg',
    designUrl: SUP01_URL, designSetup: "openSup('c03-modellib');", visibleOnly: true,
  },
  {
    // C03 仅我的模型 + 编辑态：编辑表单 + 内置隐藏提示（ml-mode-edit / ml-only-on / ml-builtins-hidden / ml-custom-row-plain）。
    id: 'c03-modellib-custom-only', sizes: ['expanded', 'medium', 'compact'], root: '#dlgModelLib .dlg',
    designUrl: SUP01_URL, designSetup: "openSup('c03-modellib-custom-only');", visibleOnly: true,
  },
  {
    // C04 /help：命令搜索 + 语法侧栏。
    id: 'c04-help', sizes: ['expanded', 'medium', 'compact'], root: '#dlgCmdHelp .dlg',
    designUrl: SUP01_URL, designSetup: "openSup('c04-help');", visibleOnly: true,
  },
  {
    // C04 /status：运行时健康横幅 + 8 项指标。
    id: 'c04-status', sizes: ['expanded', 'medium', 'compact'], root: '#dlgCmdStatus .dlg',
    designUrl: SUP01_URL, designSetup: "openSup('c04-status');", visibleOnly: true,
  },
  {
    // C04 /models：当前模型条 + 搜索 + 模型网格。
    id: 'c04-models', sizes: ['expanded', 'medium', 'compact'], root: '#dlgCmdModels .dlg',
    designUrl: SUP01_URL, designSetup: "openSup('c04-models');", visibleOnly: true,
  },
  // ---------------- 第二批补稿（二）（批 10b；批准草案 C05/C06 段 2026-12-04 整体批准，sup-01 迁入段为事实源） ----------------
  // 转录态：root 取 #transcript（批准草案 data-note 的建议口径——四个状态里默认转录由迁入段
  // 的 #transcriptDefault 隐藏规则整层收起，比对根内只剩状态本体；整画布 #canvas 不取：稿架
  // chrome（tb-nav 等）不进切片、两侧不齐）。visibleOnly：三个隐藏 .sup 与隐藏的
  // #transcriptDefault 不参与比对（任务 8 既有口径）。
  // App 侧：固定装置在真实 #transcript 壳里常挂 SubagentSup / ReasoningSup（组件零开合状态，
  // 两状态分支同挂），data-sup 走 URL 声明的状态名 override（c03-/c04- 同款）；App 侧的
  // #transcriptDefault 是空占位（隐藏后无可见内容，与设计侧隐藏后的可见集相同）。无 interact：
  // 比对根内没有需要归一的元素（hidden wrapper 两侧都不可见）。
  {
    // C05 折叠四态：running / completed+nickname / failed / stopped 四张卡同挂。
    id: 'c05-subagent', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c05-subagent');", visibleOnly: true,
  },
  {
    // C05 展开时间线：model + 任务 + 嵌套工具卡 + 旁白 + 分页 + 截断提示 + 结果。
    id: 'c05-subagent-open', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c05-subagent-open');", visibleOnly: true,
  },
  {
    // C06 稳态：独立思考展开含复制（路径 A）+ 回答前置折叠（路径 B）。
    id: 'c06-reasoning', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c06-reasoning');", visibleOnly: true,
  },
  {
    // C06 流式思考中：自动展开 + shimmer + caret（动效由 freeze 定格）。
    id: 'c06-reasoning-streaming', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c06-reasoning-streaming');", visibleOnly: true,
  },
  // ---------------- 第二批补稿（三）（批 10c；批准草案 C07/C08/C09/C11 段用户整体批准，sup-01 迁入段为事实源） ----------------
  // 转录态（C07/C08/C09）：root 取 #transcript（批准草案 data-note 的建议口径——三个状态里默认
  // 转录由迁入段的 #transcriptDefault 隐藏规则整层收起，比对根内只剩状态本体；整画布 #canvas 不取：
  // 稿架 chrome（tb-nav 等）不进切片、两侧不齐——批 10b 同款论证）。visibleOnly：其余隐藏 .sup 与
  // 隐藏的 #transcriptDefault 不参与比对（任务 8 既有口径）。
  // App 侧：固定装置在真实 #transcript 壳里常挂五个转录补稿组件（批 10b 的 SubagentSup/ReasoningSup
  // + 本批 MemoryCitationsSup/CompactionSup/TaskNotificationSup，组件零开合状态），data-sup 走 URL
  // 声明的状态名 override（c05-/c06- 同款）；无 interact（比对根内没有需要归一的元素）。
  {
    // C07 记忆引用：普通回复下展开态（3 条：有 note / 无 note / 长路径折行）+ 计划卡下折叠态（1 条）。
    id: 'c07-memory-citations', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c07-memory-citations');", visibleOnly: true,
  },
  {
    // C08 压缩分隔行三态：done+折叠摘要 / running 脉冲（sdot 动画由 freeze 定格）/ failed 高对比。
    id: 'c08-compaction', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c08-compaction');", visibleOnly: true,
  },
  {
    // C08 摘要展开态：done 分隔行 + <details open> 展开完整 Markdown 摘要卡（含 strong/ul/code）。
    id: 'c08-compaction-summary', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c08-compaction-summary');", visibleOnly: true,
  },
  {
    // C09 任务通知行：completed 绿态 + 紧随其后的普通助手结果消息 + 非 completed 琥珀态。
    id: 'c09-task-notification', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c09-task-notification');", visibleOnly: true,
  },
  // composer 上方堆叠态（C11）：root 取 .comp-top（批准草案两个建议口径取 .comp-top——同
  // l0.chat.queue 既有根口径，状态本体（.sched-list 与 .qcard）全在 comp-top 内；#composer 备选
  // 不取：inputcard 不是状态本体）。visibleOnly：隐藏的另一半 .sched-list、.qcard（非 withq 态）、
  // permcard 与 attRow 不参与比对。C11 保留默认转录作上下文（批准草案注释），转录不入比对根。
  // App 侧：固定装置 ChatScheduledState = 真实 ChatPane（chatDemo 转录语境）+ ScheduledDemoComposer
  // （comp-top 孩子序照 sup-01 迁入段：steer-slot → 两 .sched-list → sup 化 #qcard → permcard → attRow）。
  {
    // C11 定时列表：pending×2（含长文案省略）+ failed×1。
    id: 'c11-scheduled', sizes: ['expanded', 'medium', 'compact'], root: '.comp-top',
    designUrl: SUP01_URL, designSetup: "openSup('c11-scheduled');", visibleOnly: true,
  },
  {
    // C11 定时列表 + SSOT .qcard 共存堆叠（sup-01 集成措施：既有 #qcard 加 .sup .sup-c11-qcard，
    // 仅本状态放开——全枚举受影响状态见 lane5-report-batch10c.md「集成措施」节）。
    id: 'c11-scheduled-with-qcard', sizes: ['expanded', 'medium', 'compact'], root: '.comp-top',
    designUrl: SUP01_URL, designSetup: "openSup('c11-scheduled-with-qcard');", visibleOnly: true,
  },
  // ---------------- 第二批补稿（四）（批 10d；批准草案 C12/C13/C14/C16 段用户整体批准，sup-01 迁入段为事实源） ----------------
  // 转录态（c12-transcript-media / c13-×3）：root 取 #transcript（批准草案 data-note 建议口径——
  // 四个状态里默认转录由迁入段的 #transcriptDefault 隐藏规则整层收起，比对根内只剩状态本体；
  // 整画布 #canvas 不取：稿架 chrome（tb-nav 等）不进切片、两侧不齐——批 10b/10c 同款论证）。
  // visibleOnly：其余隐藏 .sup 与隐藏的 #transcriptDefault 不参与比对（任务 8 既有口径）。
  // App 侧：固定装置 ChatBatch10dState 在真实 #transcript 壳里常挂全部补稿组件（组件零开合状态），
  // data-sup 走 URL 声明的状态名 override（c05-/c11- 同款）；无 interact（比对根内没有需要归一的元素）。
  {
    // C12 转录媒体：用户缩略图×2 + 失败占位 + 下载卡×2 + Markdown 内嵌大图 + 失败胶囊。
    id: 'c12-transcript-media', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c12-transcript-media');", visibleOnly: true,
  },
  {
    // C13 Mermaid：渲染完成态静态 SVG 卡（Q21 落定：不等待异步渲染，批准草案即此形态）+ 源码回退块。
    id: 'c13-md-mermaid', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c13-md-mermaid');", visibleOnly: true,
  },
  {
    // C13 KaTeX：行内分式/上下标 + 两块块级公式（宽式 412px 容器内横滚）。
    id: 'c13-md-katex', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c13-md-katex');", visibleOnly: true,
  },
  {
    // C13 GFM 表格：4 列标准表 + 6 列宽门禁表（窄屏横滚容器）。
    id: 'c13-md-table', sizes: ['expanded', 'medium', 'compact'], root: '#transcript',
    designUrl: SUP01_URL, designSetup: "openSup('c13-md-table');", visibleOnly: true,
  },
  // composer 态（c12-composer-attachments / c14-×2）：root 取 .comp-top / #composer（批准草案
  // data-note 建议口径——c12-att 状态本体全在 comp-top 内（l0.chat.queue 同款根口径，inputcard
  // 不是状态本体，#composer 备选不取）；c14 两态状态本体（上弹菜单 + 镜面输入）全在 composer 内，
  // #canvas 备选不取：c14 保留默认转录作上下文，整画布会把设计侧 transcriptDefault 全文卷进对账
  // 而 App 侧为空占位（语境不入根，c11 同款论证）。visibleOnly：隐藏的另一半 .sup（c12-att /
  // c14 菜单与镜像件互斥、C11 定时列表、qcard、permcard、attRow）不参与比对。
  // interact 的 .comp-tools 基线归一（c24-chat 既有归一集第③条）：比对根含 comp-tools 的状态
  // 必须归一 sup-01 的 overflow-x:auto;scrollbar-width:none 基线漂移（两侧注入 SSOT 规则值，
  // App 侧同值为 no-op——states.ts c24-chat 注释）；其余两条（bubbleDemoBtn/#l0 origin）都在根外。
  {
    // C12 待发附件：.c12-att-tray 混合四项（图片 + 超限失败 + 两文件）+ 一键恢复钮。
    id: 'c12-composer-attachments', sizes: ['expanded', 'medium', 'compact'], root: '.comp-top',
    designUrl: SUP01_URL, designSetup: "openSup('c12-composer-attachments');", visibleOnly: true,
  },
  {
    // C14 文件提及：@ 上弹 .menu.up.open（5 项命中、第 2 项 sel）+ 输入区路径高亮镜面（#ta 同规则隐藏）。
    id: 'c14-file-mention', sizes: ['expanded', 'medium', 'compact'], root: '#composer',
    designUrl: SUP01_URL, designSetup: "openSup('c14-file-mention');", visibleOnly: true,
    interact: "const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st);",
  },
  {
    // C14 输入历史：.menu.up.open 历史 4 条（第 2 条当前回溯）+ 输入区「历史 2/4」回显徽标。
    id: 'c14-input-history', sizes: ['expanded', 'medium', 'compact'], root: '#composer',
    designUrl: SUP01_URL, designSetup: "openSup('c14-input-history');", visibleOnly: true,
    interact: "const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st);",
  },
  // 整 pane 态（c16-×3）：root 取 '#pane-chat'（批准草案两个建议口径取 #pane-chat——状态本体分居
  // pane-chat 的三个容器：顶部 sticky 浮层在 chatScroll 顶、转录本体在 #transcript、底部浮钮在
  // composer 顶缘，须整 pane 同根；#canvas 备选不取：稿架 chrome 与 trail 不进切片，c24 同款论证）。
  // visibleOnly：隐藏的另一半浮层/浮钮与 transcriptDefault 不参与比对；indicator 本就 display:none。
  // interact 同 c14：.comp-tools 基线归一（composer 在根内）。无滚动/点击交互步——批准草案的
  // 三态流转是草案页评审演示（data-note「交互预览」），静态对账各状态各取静态初始呈现。
  {
    // C16 滚动到底钮：composer 顶缘上方居中浮钮 + 长对话语境（sup-c16-long）。
    id: 'c16-scroll-bottom', sizes: ['expanded', 'medium', 'compact'], root: '#pane-chat',
    designUrl: SUP01_URL, designSetup: "openSup('c16-scroll-bottom');", visibleOnly: true,
    interact: "const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st);",
  },
  {
    // C16 加载全部·待触发：顶部 sticky「加载全部消息 (148)」胶囊 + 底部浮钮同屏共存 + 长对话语境。
    id: 'c16-load-all', sizes: ['expanded', 'medium', 'compact'], root: '#pane-chat',
    designUrl: SUP01_URL, designSetup: "openSup('c16-load-all');", visibleOnly: true,
    interact: "const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st);",
  },
  {
    // C16 全部已加载：顶部 sticky「全部消息已加载」完成态胶囊 + 会话起点分隔带（浮钮不放出）。
    id: 'c16-load-all-done', sizes: ['expanded', 'medium', 'compact'], root: '#pane-chat',
    designUrl: SUP01_URL, designSetup: "openSup('c16-load-all-done');", visibleOnly: true,
    interact: "const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st);",
  },
  {
    // C12 全屏图片灯箱：root 取 '#canvas'（批准草案建议口径照取——遮罩为 88% 半透明 + backdrop
    // blur，背后透出的 L0 转录语境与灯箱一体进 W2/W3，整画布才能承载；c24-* 同为 #canvas 整画布口径）。
    // interact 归一三处（两侧同段执行，App 侧同值/同目标为 no-op 或终值；c24-chat 既有归一集）：
    // ① bubbleDemoBtn 文案（DEV-012）；② #l0 transform-origin（产品 openNode 按节点位置算 origin，
    // sup-01 静态标记无内联 origin，两侧归一 50% 50%）；③ .comp-tools 基线漂移。transcriptDefault
    // 解包不需要：c12-lightbox 下它由 #transcriptDefault 隐藏规则整层收起（隐藏子树不入比对）。
    id: 'c12-lightbox', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c12-lightbox');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st);",
    exempt: ['DEV-012'],
  },
  // ---------------- 第 6 期任务 1：Terminal v2（SSOT L2592-2653，root=#pane-term） ----------------
  // 设计侧的函数均为页面全局；App 侧固定装置（fixture/states.tsx 的 TerminalState）用演示模式
  // props 直出同态：searchOpen / reopen / empty。reopen 定格 offset=0、不启 rAF（Review Focus 2：
  // startRing 是 rAF 驱动的 JS 动画，getAnimations 冻不住）——interact 两侧同段执行，App 侧
  // 同值为 no-op；design 侧 rAF 尾帧由 freeze 的 cancelAnimationFrame 收走。
  {
    id: 'l0.term', sizes: ['expanded', 'medium', 'compact'], root: '#pane-term',
    designSetup: "openTool('term', PROJECTS[0]);",
  },
  {
    id: 'l0.term.search', sizes: ['expanded', 'medium', 'compact'], root: '#pane-term',
    designSetup: "openTool('term', PROJECTS[0]); tmSearchShow();",          // L2646
    // tmSearchShow 会 focus 输入框：:focus-visible 的全局规则（s01 的 border-radius/outline-offset
    // 与 --cw/--frame-r）只落在设计侧 → W2 不等；两侧同段 interact 归一为「未聚焦」
    // （l0.shell 文案归一同一既有做法；App 侧 activeElement=body，同段为 no-op）。
    interact: "var ae=document.activeElement; if(ae&&ae!==document.body)ae.blur();",
  },
  {
    id: 'l0.term.reopen', sizes: ['expanded', 'medium', 'compact'], root: '#pane-term',
    designSetup: "openTool('term', PROJECTS[0]); tmClose(1);",              // L2626
    // interact 定格 offset=0、文案 8s 之后，还要就地取消 pending rAF（l2.preview-ring 同款尾巴）：
    // startRing 的下一帧会在 interact 与 freeze 之间落笔（实测把 offset 写成 0.885），不取消则
    // 设计侧定格值随帧漂移；App 侧演示模式本就不启 rAF，同段为 no-op。
    interact: "var f=document.getElementById('rgFg'); if(f)f.style.strokeDashoffset='0'; var t=document.getElementById('reopenTxt'); if(t)t.textContent='重新打开 zsh（8s）'; for(var i=requestAnimationFrame(function(){});i>0;i--)cancelAnimationFrame(i);",
  },
  {
    id: 'l0.term.empty', sizes: ['expanded', 'medium', 'compact'], root: '#pane-term',
    designSetup: "openTool('term', PROJECTS[0]); tmClose(1); tmClose(2);",
  },
  // ---------------- 第 6 期任务 3：Files 与编辑器（SSOT L1349-1393，root=#pane-files） ----------------
  // SSOT 初始态：树可见、StreamingMarkdown.tsx 行 .sel、编辑器隐藏（.editor 常驻 DOM，无
  // data-files 属性时被 s08 切片的 display:none 收起；.ed-back 仅 compact 档放出 L527-528）。
  // App 侧固定装置（fixture/states.tsx 的 FilesState）用演示模式渲染同一棵树字面量；交互行为
  // （data-kg 折叠 / compact 打开文件设 data-files / #edBack 返回，L2720-2726 + L2283）是动态
  // 路径，不进静态对账——由 src/m3x/tests/filesPane.test.tsx 钉住。
  {
    id: 'l0.files', sizes: ['expanded', 'medium', 'compact'], root: '#pane-files',
    designSetup: "openTool('files', PROJECTS[0]);",
  },
  // ---------------- 第 6 期任务 4：Git 四视图（SSOT L1398-1467，root=#pane-git / #commitBox） ----------------
  // SSOT 初始态：changes 视图 .on、#commitBox.show、#branchMenu 收起、首条已暂存行 .sel（L1430）。
  // App 侧固定装置（fixture/states.tsx 的 GitState + DEMO_GIT 常量）渲染同一份字面量；交互行为
  // （switchGitView / AI 提交 / data-gop 家族 / 分支菜单 / .chg 单选，L2656-2686）是动态路径，不进
  // 静态对账——由 src/m3x/tests/gitPane.test.tsx 钉住。
  {
    id: 'l0.git.changes', sizes: ['expanded', 'medium', 'compact'], root: '#pane-git',
    designSetup: "openTool('git', PROJECTS[0]);",
  },
  {
    id: 'l0.git.commit', sizes: ['expanded', 'medium', 'compact'], root: '#commitBox',
    designSetup: "openTool('git', PROJECTS[0]);",
  },
  {
    id: 'l0.git.history', sizes: ['expanded', 'medium', 'compact'], root: '#pane-git',
    designSetup: "openTool('git', PROJECTS[0]); switchGitView('history');",
  },
  {
    id: 'l0.git.branches', sizes: ['expanded', 'medium', 'compact'], root: '#pane-git',
    designSetup: "openTool('git', PROJECTS[0]); switchGitView('branches');",
  },
  {
    id: 'l0.git.worktrees', sizes: ['expanded', 'medium', 'compact'], root: '#pane-git',
    designSetup: "openTool('git', PROJECTS[0]); switchGitView('worktrees');",
  },
  // ---------------- 第 6 期任务 5：GitHub 看板（SSOT L1472-1497，root=#pane-board / #dlgIssue .dlg） ----------------
  // SSOT 初始态：toolbar 全家（#ghRepo/#ghLoad/#ghSearch/#ghLabel/#ghSort/#ghDir/#ghRefresh）、
  // .gh-banner.show 只读横幅、.gh-loadbar 收起、两列 GH_O/GH_C 字面（ghRender L2693 的缺省排序 =
  // 更新时间降序）、#dlgIssue 收起。App 侧固定装置（fixture/states.tsx 的 BoardState）用演示模式
  // 直出同一份字面量；交互行为（过滤/排序/方向/刷新/Load 流程/Issue 对话框回填，L2693-2718）
  // 是动态路径，不进静态对账——由 src/m3x/tests/boardPane.test.tsx 钉住。
  // ov.issue 归 p7 的 overlays/IssueDialog.tsx + IssueState 装置（集成收口批 CP5 议程⑨落地：
  // 产品 #dlgIssue 由 BoardSurface 经 createPortal 挂 #canvas 渲染 overlays 版，tools/board 最小版
  // 与其 issueOpen 装置通道已退役）——本节只保留 l0.board / l0.board.loading。
  {
    id: 'l0.board', sizes: ['expanded', 'medium', 'compact'], root: '#pane-board',
    designSetup: "openTool('board', PROJECTS[0]);",
  },
  {
    // wavy 波浪是 CSS 动画——由 harness 冻结协议处理，无需人工归一；两侧同段 interact（App 侧
    // React 状态直出的静态装置上，interact 的 DOM 改写与设计侧同段同值）。
    id: 'l0.board.loading', sizes: ['expanded', 'medium', 'compact'], root: '#pane-board',
    designSetup: "openTool('board', PROJECTS[0]);",
    interact: "document.getElementById('ghLoadBar').classList.add('show'); document.getElementById('ghLoad').disabled = true;",
  },
  // ---------------- 第 6 期任务 6：Project Stats（SSOT L1502-1523，root=#pane-stats，DEC-10） ----------------
  // SSOT 初始态：.statswrap 的 t-title/t-body-s 副标题 + 三 .stat-card 示意值 + 五 .hbar-row 内联
  // width 逐值 + 两组 .list-row。App 侧固定装置（fixture/states.tsx 的 StatsState）用演示模式直出
  // 同一份字面量（DEC-10 mock 策略：对账不发网络请求）；产品取数（rpc /stats）与失败兜底是动态
  // 路径，不进静态对账——由 src/m3x/tests/statsPane.test.tsx 钉住。
  {
    id: 'l0.stats', sizes: ['expanded', 'medium', 'compact'], root: '#pane-stats',
    designSetup: "openTool('stats', PROJECTS[0]);",
  },
  // ---------------- 设置 8 分区（第 7 期任务 2；SSOT L1567–1672 的 #dlgSettingsLayer） ----------------
  // 只比 .dlg：scrim 半透明，背后是画布内容（ov.confirm 同款口径）。designSetup 两行——先开再切节
  //（子计划任务 2 Step 5 原文）；缺省节即 agents（SSOT L1580 静态初始态），其余七节经 nav 点按切换。
  // 八个状态的 id 后缀与 SSOT 的 data-sec 值一致（fixture 按它选 SettingsDialog 的 demo 分区）。
  {
    id: 'ov.settings.agents', sizes: ['expanded', 'medium', 'compact'], root: '#dlgSettingsLayer .dlg',
    designSetup: 'openSettings();',
  },
  {
    id: 'ov.settings.appear', sizes: ['expanded', 'medium', 'compact'], root: '#dlgSettingsLayer .dlg',
    designSetup: "openSettings(); document.querySelector('#setNav .ni[data-sec=\"appear\"]').click();",
  },
  {
    id: 'ov.settings.git', sizes: ['expanded', 'medium', 'compact'], root: '#dlgSettingsLayer .dlg',
    designSetup: "openSettings(); document.querySelector('#setNav .ni[data-sec=\"git\"]').click();",
  },
  {
    id: 'ov.settings.api', sizes: ['expanded', 'medium', 'compact'], root: '#dlgSettingsLayer .dlg',
    designSetup: "openSettings(); document.querySelector('#setNav .ni[data-sec=\"api\"]').click();",
  },
  {
    id: 'ov.settings.notif', sizes: ['expanded', 'medium', 'compact'], root: '#dlgSettingsLayer .dlg',
    designSetup: "openSettings(); document.querySelector('#setNav .ni[data-sec=\"notif\"]').click();",
  },
  {
    id: 'ov.settings.remote', sizes: ['expanded', 'medium', 'compact'], root: '#dlgSettingsLayer .dlg',
    designSetup: "openSettings(); document.querySelector('#setNav .ni[data-sec=\"remote\"]').click();",
  },
  {
    id: 'ov.settings.security', sizes: ['expanded', 'medium', 'compact'], root: '#dlgSettingsLayer .dlg',
    designSetup: "openSettings(); document.querySelector('#setNav .ni[data-sec=\"security\"]').click();",
  },
  {
    id: 'ov.settings.about', sizes: ['expanded', 'medium', 'compact'], root: '#dlgSettingsLayer .dlg',
    designSetup: "openSettings(); document.querySelector('#setNav .ni[data-sec=\"about\"]').click();",
    // about 卡的标题/正文宽度由中英混排文本推进驱动（fit-content 的 flex 项）——两侧码点逐字
    // 相同的同一串在设计页（ICB 1308）与产品页（1280）量化出恰 2 个 LayoutUnit 的宽度差（探针
    // 证据见本类型 skip 字段的注释，2026-12-06 B0）。width/transform-origin 属同族噪音，定点跳过；
    // 其余 320+ 元素与全部其它属性照常逐项比对。
    skip: ['width', 'transform-origin'],
  },
  {
    // 统一反馈 snackbar（第 7 期任务 4 = §7.5 任务 7.5，SSOT L1743 / snack() L1889）。设计侧
    // designSetup 调 SSOT 的 snack() 加 .show；App 侧固定装置走真实 FeedbackHost + showSnackbar
    // （states.tsx SnackbarState，文案同值）。2600ms 自动退场的计时由 freeze 统一清掉，两侧一致。
    id: 'ov.snackbar', sizes: ['expanded', 'medium', 'compact'], root: '#snackbar',
    designSetup: "snack('已新建「新会话 · 第 1 号」');",
  },
  {
    // 登录屏（第 7 期任务 5 = §7.5 任务 7.4，SSOT L1731–1741 的 #scrLogin）。
    // #scrLogin 为 position:absolute;inset:0;z-index:210，铺满整张画布；designSetup 调 SSOT openScr('login')。
    id: 'ov.login', sizes: ['expanded', 'medium', 'compact'], root: '#scrLogin',
    designSetup: "openScr('login');",
  },
  {
    // C21 首账户初始化（第 7 期任务 5 = §7.5 任务 7.4，补稿 sup-01 L2210–2220）。
    // root 用 '#scrLogin'（同 ov.login；#scrLogin 铺满整张画布，W3 截完整画布像素）：sup-01 在
    // data-sup="c21-setup" 下只切出 #scrLogin/.login-card.sup、不隐藏背后被 z-index:210 完全遮挡的
    // #l2（且 #l2 含任务 8 C18 的 const-star/const-more/archive 标记），而产品 AuthGate 在 needsSetup
    // 态不挂载工作区；visibleOnly:true 跳过 sup-01 内被隐藏的 .login-card:not(.sup)，无需任何 interact。
    id: 'c21-setup', sizes: ['expanded', 'medium', 'compact'], root: '#scrLogin',
    designUrl: SUP01_URL, designSetup: "openSup('c21-setup');", visibleOnly: true,
  },
  // ---------------- C28 新建项目向导（第 7 期任务 6；补稿 sup-01 L2223–2252 的 #dlgWizard） ----------------
  // 只比 .dlg（scrim 半透明，与 ov.worktree/ov.settings.* 同款口径）；visibleOnly:true 跳过补稿内另一屏的
  // display:none 元素（c28-wizard1 下隐藏 .wz-2/.wz-acts-2，c28-wizard2 下隐藏 .wz-1/.wz-acts-1）。
  {
    id: 'c28-wizard1', sizes: ['expanded', 'medium', 'compact'], root: '#dlgWizard .dlg',
    designUrl: SUP01_URL, designSetup: "openSup('c28-wizard1');", visibleOnly: true,
  },
  {
    id: 'c28-wizard2', sizes: ['expanded', 'medium', 'compact'], root: '#dlgWizard .dlg',
    designUrl: SUP01_URL, designSetup: "openSup('c28-wizard2');", visibleOnly: true,
  },
  {
    // ⌘K 空间搜索（第 7 期任务 7 = §7.5 任务 7.7，SSOT L1557–1564 的 #searchview）。
    // #searchview 为 position:absolute;inset:0;z-index:120 的整画布覆盖层（背景自带 color-mix +
    // backdrop-filter，隔离后两侧同样以自身绘制的像素比对）。designSetup 调 SSOT 的
    // togglePalette(true)（开时清空输入 + 跑一次空过滤 + 聚焦 #svInput，L2841–2846——所以对账态
    // 每个条目都带 style="display:flex"）；App 侧固定装置由 PaletteState 以 open 挂载（open 状态在
    // App/固定装置的持有方，同一行为），providers 喂 SSOT 同值演示数据（含 Git / 文件 / 提交）。
    // DEV-033（C18 任务 8b）：App 侧的搜索条下多 .sv-modes 模式行（sup-01 补稿，SSOT 主稿没画）
    // ——interact 在两侧把它归一到无（SSOT 侧无匹配为 no-op），四模式本体由 c18-search-* 三态
    // 正向对账（l2.world 的 DEV-030/031 同款做法，不改 SSOT、不改补稿件）。
    id: 'ov.palette', sizes: ['expanded', 'medium', 'compact'], root: '#searchview',
    designSetup: 'togglePalette(true);',
    interact: "document.querySelectorAll('#searchview .sv-modes').forEach(function(el){el.remove();});",
    exempt: ['DEV-033'],
  },
  // ---------------- C18 会话管理前半（任务 8a；事实源 = design-X1-412-sup-01 的 c18 段，CP2 批准） ----------------
  // visibleOnly 与 c24/c21/c28 同口径：补稿件的静态演示后台不参与比对。data-sup 由固定装置经
  // useSupState override 如实写入（演示状态，产品成立条件随后续施工补进——supState.ts 注）。
  {
    // L1 的会话筛选与归档卡（sup-01 c18-l1：sess-filters 四胶囊 + 2 张归档卡）。root '#l1'
    // 不透明整层；level 1 下 #l2 visibility:hidden（#world 的星座头两元素不参与比对）。
    // App 侧固定装置走导航引擎 openProject（l1.project 同款纪律）+ ProjectLayer 的
    // archivedSessions prop 喂 sup-01 同值演示卡（DesignFixturePage 的 C18_DEMO_ARCHIVED）。
    // interact 同 c24-l1：sup-01 的 #l1 静态标记带手摆 transform-origin（8% 27.7359%），
    // openSup 只切类不动它；两侧归一到产品的 50% 40%（App 侧同值写 = no-op）。
    id: 'c18-l1', sizes: ['expanded', 'medium', 'compact'], root: '#l1',
    designUrl: SUP01_URL, designSetup: "openSup('c18-l1');", visibleOnly: true,
    interact: "document.getElementById('l1').style.transformOrigin='50% 40%';",
  },
  {
    // 第一个节点的展开菜单（sup-01 c18-node-menu：四动作 + 归档五动作）。菜单的放出由
    // #canvas[data-sup] 的切片规则承担（display:block + menuin 动画，freeze 推到终态——两侧同机制）；
    // root 与 l2.node-menu 同款取法。世界用与 l2.node-menu 同一份演示世界（WorldState）。
    // interact 归一一处（两侧同段执行，App 侧同值为等值写、设计侧同值 no-op）：sup-01 的节点
    // 微漂时长是静态烙在标记里的（8.7s / -2.3s），App 侧按 WorldState 的种子随机现取——把两侧
    // 第一个节点的 animation-duration/delay 归一到补稿字面量（l2.preview-ring 归 left/top、
    // c24-chat 归 transform-origin 的同一既有做法，不改补稿件）。
    id: 'c18-node-menu', sizes: ['expanded', 'medium', 'compact'],
    root: '#world .constellation:first-of-type .node:first-of-type',
    designUrl: SUP01_URL, designSetup: "openSup('c18-node-menu');", visibleOnly: true,
    interact: "const n=document.querySelector('#world .constellation:first-of-type .node:first-of-type'); n.style.animationDuration='8.7s'; n.style.animationDelay='-2.3s';",
  },
  {
    // C18 星座头正向对账（R1 修订批，CP5 议程⑮验收第 4 点 = 批 8a 评审 P3-1 的落地）：修订后的
    // 星座头整体——已星标常显的 const-star（data-starred，常显规则随修订成为无条件）、流外定位的
    // const-star / const-menu-anchor（expanded / medium）、贴回主稿位置的 const-halo（expanded /
    // medium；compact 档 halo display:none、按钮 44px 命中区常显）。设计侧 = sup-01 c18-consthead
    // （level 2，世界可见，首个星座 dui 已星标）；App 侧 = fixture 的 ConstHeadState（WorldState
    // 同款组合 + starredProjectIds={'dui'}，states.tsx）。
    // 注意 l2.world 与 W4 定格帧的归一口径不变（DEV-030：星座头新元素在那些状态里照旧归一到无，
    // 与主稿比对）；本状态是不归一的正向钉——只归一 sup-01 稿架底版对 CP3 修订（PROP-004/005，
    // DEV-040 登记）的滞后，与节点微漂（c18-node-menu 同款）。
    // interact 两侧同段执行；App 侧同为等值写（inline 覆盖与级联同值）= no-op：
    // ① sup-01 的 const-label 缺主稿 L160 的 min-width/max-width/white-space（inline 补齐），
    //    项目名是裸文本节点（主稿 L1986 已包 .const-name span，sup-01 底版未回移植）——两侧统一
    //    包 span 并给主稿 L161 的五条声明（inline，两侧 style 槽同值）；
    // ② 节点缺 s21 compact 的 min-width:0（PROP-005）——两侧 inline 同值；
    // ③ 首个节点的微漂 animation 归一到补稿字面量（sup-01 静态烙值 8.7s / -2.3s vs App 种子随机）。
    // ④ 已星标钮的 `on` 类：组件 starred 分支渲染 'const-star on'（warn 配色走 s22 的 .const-star.on
    //    规则），sup-01 标记只有 data-starred（配色走状态作用域规则）——两侧统一加 on（App 侧等值 no-op）。
    // sup-01 本体的回移植归第 9 期补稿回填批（DEV-040），本状态不放宽任何判据。
    id: 'c18-consthead', sizes: ['expanded', 'medium', 'compact'],
    root: '#world .constellation:first-of-type',
    designUrl: SUP01_URL, designSetup: "openSup('c18-consthead');", visibleOnly: true,
    interact: "document.querySelectorAll('#world .const-label').forEach(function(b){b.style.minWidth='0';b.style.maxWidth='100%';b.style.whiteSpace='nowrap';var t=Array.from(b.childNodes).filter(function(n){return n.nodeType===3&&n.nodeValue.trim()!==''})[0];if(t){var s=document.createElement('span');s.className='const-name';s.style.cssText='min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';s.textContent=t.nodeValue.trim();b.replaceChild(s,t);}});document.querySelectorAll('#world .constellation .const-name').forEach(function(s){s.style.cssText='min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';});document.querySelectorAll('#world .constellation .node').forEach(function(n){n.style.minWidth='0';});document.querySelectorAll('#world .const-star[data-starred]').forEach(function(b){b.classList.add('on');});var n=document.querySelector('#world .constellation:first-of-type .node:first-of-type'); n.style.animationDuration='8.7s'; n.style.animationDelay='-2.3s';",
  },
  {
    // C19 编辑器能力三态（8b-1，批准草案 c19-c27 的 C19 段逐字整合；预裁 Q1–Q6 = 起草者建议）。
    // 设计侧 = sup-01 c19-*（SUPS：level 0、pane-files）；App 侧 = fixture 的 FilesState sup 变体
    // （C19 演示字面量，states.tsx）+ useSupState override。视图模式的初始形态 = 草案标记原样：
    // canvas data-files-view="detailed"、simple 键 .on；expanded 档编辑器停靠随 data-sup 的门
    // 两侧同机制（Q1：树 + 编辑器并排）。visibleOnly：C19 增量在无 data-files-view 的对账态
    // （l0.files 族）由基线 display:none 压住，不参与比对——l0.files 本身不回退。
    id: 'c19-editor-views', sizes: ['expanded', 'medium', 'compact'], root: '#pane-files',
    designUrl: SUP01_URL, designSetup: "openSup('c19-editor-views');", visibleOnly: true,
  },
  {
    // 搜索态（Q5 同族口径：单状态）：搜索行预填「message」（草案静态 value）输入即搜，命中
    // MessageList.tsx / SteeredMessageCard.tsx 两行，其余行整行 .ft-hide（隐藏子树两侧同跳过）；
    // data-ft-filtered="1" 时列头随过滤隐藏（草案规则，对账期对输入值定格）。
    id: 'c19-editor-search', sizes: ['expanded', 'medium', 'compact'], root: '#pane-files',
    designUrl: SUP01_URL, designSetup: "openSup('c19-editor-search');", visibleOnly: true,
  },
  {
    // 右键菜单态：进状态即在选中文件行展开文件变体（重命名/删除(danger)/复制路径/下载 +
    // 分隔线；Q5：目录变体经右键交互查看，不另立对账状态）。interact 归一菜单位置（两侧同段
    // 执行；App 侧渲染的就是同一静态值，等值写 = no-op）：草案 JS 按 .sel 行实算定位，而 .sel
    // 行被「message」预滤藏掉后 getBoundingClientRect 归零、坐标落 .fileswrap 外的小数值——
    // 两侧统一钉到标记静态值（sup-01 C19 标记 style="min-width:200px;top:120px;left:150px"）。
    id: 'c19-editor-menu', sizes: ['expanded', 'medium', 'compact'], root: '#pane-files',
    designUrl: SUP01_URL, designSetup: "openSup('c19-editor-menu');", visibleOnly: true,
    interact: "var m=document.getElementById('ftMenu'); if(m){m.style.left='150px';m.style.top='120px';}",
  },
  // ---------------- C18 ⌘K 四模式（任务 8b；事实源 = sup-01 的 c18-search-* 三段，CP2 批准） ----------------
  // 与 ov.palette 同一覆盖层（root '#searchview'，隔离后以自身绘制的像素比对）。designSetup =
  // openSup('c18-search-*')（SUPS 表 level 2 + search:true——#searchview.open + data-sup + data-level=2，
  // 切片规则放出行块、隐画布节点列表 #svBody>.sv-sec/.sv-item、点亮当前模式胶囊）；App 侧固定装置
  // = PaletteSearchState（open + 对应 mode，states.tsx 喂 sup-01 同值演示数据），data-sup 由
  // DesignFixturePage 的 useSupState override 按 URL 状态名如实写（c18-l1 同款）——两侧同机制，
  // CSS 一字不改。visibleOnly：设计侧 #svBody 里被 L181 隐藏的画布节点列表与另两个隐藏 .sup 块、
  // 隐藏条目的内联样式差异不参与比对（任务 8 既有口径）；产品侧的画布节点条目在模式态不写内联
  // display（见 Palette.tsx 文件头），两侧隐藏条目同构。
  {
    id: 'c18-search-recent', sizes: ['expanded', 'medium', 'compact'], root: '#searchview',
    designUrl: SUP01_URL, designSetup: "openSup('c18-search-recent');", visibleOnly: true,
  },
  {
    id: 'c18-search-content', sizes: ['expanded', 'medium', 'compact'], root: '#searchview',
    designUrl: SUP01_URL, designSetup: "openSup('c18-search-content');", visibleOnly: true,
  },
  {
    id: 'c18-search-archived', sizes: ['expanded', 'medium', 'compact'], root: '#searchview',
    designUrl: SUP01_URL, designSetup: "openSup('c18-search-archived');", visibleOnly: true,
  },
  // ---------------- C20 Git 确认弹窗（工具面 8b-2；批准草案 c19-c27 的 C20 段，12-06 预裁 Q7/Q8） ----------------
  // 8b-2 只落了 sup-01 的 CSS+DOM 增量（fc5bdf0），稿架三件与对账登记由整合批首步补齐（12-07 接手核账）。
  // 两态都挂在 git 面上（SUPS 表 level 0 + pane-git）；背后 branches 视图/分支菜单为动作来源上下文，
  // 由切片放出规则切换（快照 DOM 无 data-closed，:not([data-closed]) 门直接成立），designSetup 只需
  // openSup。visibleOnly + 只比弹窗本体（ov.confirm 同款口径：scrim 半透明，背后是画布内容）。
  // App 侧固定装置 = GitConfirmC20State / GitNewBranchC20State（GitState branches + sup-01 弹窗 DOM
  // 逐字；C20 施工前无真组件，10a 补稿先例——组件先行只进固定装置，产品通道随 C20 施工迁移），
  // data-sup 由 DesignFixturePage 的 useSupState override 按 URL 状态名如实写（c19-editor-* 同款）。
  {
    // 删除分支确认（Q7 一稿代表全部确认弹窗）：#dlgConfirm 外壳同位复用——底版（会话删除确认）
    // 由整合规则藏起，Git 变体（.sup-c20-git）为对账根本体。
    id: 'c20-git-confirm', sizes: ['expanded', 'medium', 'compact'], root: '#dlgConfirm .sup-c20-git',
    designUrl: SUP01_URL, designSetup: "openSup('c20-git-confirm');", visibleOnly: true,
  },
  {
    // 新建分支（Q8：.dlg 外壳 + .tfield，SSOT 既有原语；空名禁用创建钮）。
    id: 'c20-git-newbranch', sizes: ['expanded', 'medium', 'compact'], root: '#dlgNewBranch .dlg',
    designUrl: SUP01_URL, designSetup: "openSup('c20-git-newbranch');", visibleOnly: true,
  },
  // ---------------- C15 WS 断线 chip（W1-d2 整合批 2026-12-10；批准草案 = 批 6 报告 §八，
  // GATE-RECORD「议程外补登记」C15 行 12-04 批准） ----------------
  // L0 顶栏 .cv-spacer 之后、#bubbleDemoBtn 之前的 statuschip.warn（SUPS 表 level 0 + pane-chat）。
  // root 取 '.cv-top.l0-top'（顶栏条本体——l2.topbar 的 root '#l2 .cv-top' 同族先例）：状态本体
  // （chip + 它在顶栏行内的位置契约）全在 .cv-top 内，草案建议的整画布口径不取——sup-01 静态 L0
  // 的默认转录带批 10b 迁移的 #transcriptDefault 包裹（App 固定装置没有这层），整画布会把与状态
  // 无关的转录结构卷进对账（C14 的 #composer 备选不取：稿架 chrome 不进根，同款论证）。
  // visibleOnly 同族现行写法（补稿状态全带）；DEV-012 豁免 = bubbleDemoBtn 文案（c24-chat 同款）。
  // App 侧固定装置 = c24-chat 同款星座（第一个项目 + 第一个会话，trail 名字与设计一致），data-sup 走
  // URL 声明的状态名 override；wsChip DOM 由 L0TrailTop 按 wsOffline prop 渲染（App 消费
  // useWebSocket().connectionStatus 的同一通道——固定装置按 URL 状态名折算 prop）。
  // interact 归两处（两侧同段执行，App 侧同值/同目标为 no-op 或终值）：① bubbleDemoBtn 文案
  // （DEV-012，c24-chat 同款）；② 设计侧 #wsChip 摘 .sup——sup-01 静态标记带 .sup（[data-sup] .sup
  // 基线隐藏用，评审 4(a)），App 的 wsChip 按 c01-cli ③ 同款不带该类（产品可见性由 React 挂载承载、
  // 不依赖 data-sup——supState.ts 头注 c15 段的裁决；chip 无 .sup 时基线不作用，摘除是显示中性的
  // 类名归一，App 侧无该类为 no-op）。
  {
    id: 'c15-offline', sizes: ['expanded', 'medium', 'compact'], root: '.cv-top.l0-top',
    designUrl: SUP01_URL, designSetup: "openSup('c15-offline');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('wsChip').classList.remove('sup');",
    exempt: ['DEV-012'],
  },
  // ---------------- 设置面补稿五状态（9b-甲首步整合 2026-12-11；批准草案 c17-c23 段，
  // GATE-RECORD p7 任务 9a 行【12-06 预裁】Q1–Q12 批准，逐项 = 草案画法） ----------------
  // 五状态都叠在设置对话框上（草案 intro 的 SUPS 登记口径：均 level 0 + pane-chat 衬底——pane 只
  // 驱动草案页衬底与 dock 高亮，level/pane 不进 W1/W3）。designSetup 只需 openSup：整合后的 sup-01
  // openSup 编码「开设置对话框 + 切分区/子页签 + 放内层」整套动作（草案 data-note「对账通道预注」
  // 的原样上移；开层完全由放出规则承担——设计侧不加 .open 类（W1 骨架比 class，两侧同类 = 两侧
  // 都裸壳，sup-01 脚本段裁定；首跑 parity 抓出的 .open 单侧在场即此实证））。visibleOnly 同族现行
  // 写法（补稿状态全带）。root 按 12-06 预裁 Q11 批准原文「root 取 '#dlgSettingsLayer .dlg'（两层
  // 都要入镜的状态才用 '#canvas'，在 states.ts 里写明）」：C17/C23 单层取 .dlg（同 ov.settings.*
  // 八态口径——scrim 半透明，背后是画布内容），C22 三态两层入镜（设置对话框 + 内嵌 .dlg.wide）
  // 取 '#canvas'——背景 = sup-01 静态 L0 会话面（与 c24-chat 同一静态底），归一 interact 与
  // c24-chat 四件同款 + 一件（DEV-012 文案 / #l0 transform-origin / .comp-tools 基线 /
  // .c14-input-anchor 解包 / ⑤ #transcriptDefault 解包——sup-01 静态 L0 的默认转录带批 10b 迁移
  // 的 #transcriptDefault.tx-default 包裹而产品 ChatPane 没有（c15 注释同源），整画布 W1 首差即此
  // （scratch 探针实证：两侧序列偏移恰一位、其余逐元素 1:1）；两侧 #transcript 同类 .chat-inner、
  // 同一份切片 CSS，设计侧解包后两侧收敛到同一布局——c14-input-anchor ④ 同款口径（DEV-014 基线
  // 漂移经 interact 归一回基线，不改补稿件、不改切片；App 侧无该元素 guard no-op）。
  // 设计侧特征段（外观追加段 / 远程设备段）在首屏折叠线
  // 之下，整合的 openSup 不做草案的 scrollIntoView——两侧定格 scrollTop 0（states.ts 无滚动归一、
  // freeze 不碰滚动）。App 侧固定装置 = SettingsSupState（设置对话框壳 + C17/C22/C23 sup 增量段
  // sup-01 逐字；产品接线归 9b-乙——10a 补稿先例：组件先行只进固定装置，产品通道随施工迁移），
  // data-sup 由 DesignFixturePage 的 useSupState override 按 URL 状态名如实写（c19-editor-* 同款）。
  {
    // C17 外观·快速设置三行（Q1 独立 set-sec 段 / Q2 描述全文保留 / Q3 无图标；QuickSettings 三键
    // showRawParameters/showThinking/sendByCtrlEnter 迁移，值落 writeUserPreference）。
    id: 'c17-appearance', sizes: ['expanded', 'medium', 'compact'], root: '#dlgSettingsLayer .dlg',
    designUrl: SUP01_URL, designSetup: "openSup('c17-appearance');", visibleOnly: true,
  },
  {
    // C22-a Provider 登录（Q4 标题中文化 / Q5 草案画静态行、产品接真交互终端）：底层停在智能体→
    // 账户，内层 .dlg.wide（内嵌终端 .tmbody/.tl 词汇）叠上。
    id: 'c22-provider-login', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c22-provider-login');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st); var a=document.querySelector('.c14-input-anchor'); if(a&&a.parentNode){var pa=a.parentNode; while(a.firstChild)pa.insertBefore(a.firstChild,a); pa.removeChild(a);} var td=document.getElementById('transcriptDefault'); if(td&&td.parentNode){while(td.firstChild)td.parentNode.insertBefore(td.firstChild,td); td.parentNode.removeChild(td);}",
    exempt: ['DEV-012'],
  },
  {
    // C22-b MCP 服务器表单（Q6 单状态画「添加 + 表单 + 用户全局 + stdio」主线）。
    id: 'c22-mcp-form', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c22-mcp-form');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st); var a=document.querySelector('.c14-input-anchor'); if(a&&a.parentNode){var pa=a.parentNode; while(a.firstChild)pa.insertBefore(a.firstChild,a); pa.removeChild(a);} var td=document.getElementById('transcriptDefault'); if(td&&td.parentNode){while(td.firstChild)td.parentNode.insertBefore(td.firstChild,td); td.parentNode.removeChild(td);}",
    exempt: ['DEV-012'],
  },
  {
    // C22-c Skills 添加（Q7 取 A：底层 Skills 子页签维持 sup-01 既有段，内层画「添加技能」模态）。
    id: 'c22-skills', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c22-skills');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st); var a=document.querySelector('.c14-input-anchor'); if(a&&a.parentNode){var pa=a.parentNode; while(a.firstChild)pa.insertBefore(a.firstChild,a); pa.removeChild(a);} var td=document.getElementById('transcriptDefault'); if(td&&td.parentNode){while(td.firstChild)td.parentNode.insertBefore(td.firstChild,td); td.parentNode.removeChild(td);}",
    exempt: ['DEV-012'],
  },
  {
    // C23 Remote 设备两步确认（Q9 通知徽标附本状态——徽标在通知分区，快照停在远程分区、随隐藏
    // pane 不参与比对 / Q10「重启引擎」两步确认不画）：设备段在远程 pane 内、单层 → root 取 .dlg。
    id: 'c23-remote-confirm', sizes: ['expanded', 'medium', 'compact'], root: '#dlgSettingsLayer .dlg',
    designUrl: SUP01_URL, designSetup: "openSup('c23-remote-confirm');", visibleOnly: true,
  },
  // ---------------- C26 插件页签容器 + C27 Stats 数据源（工具面 8b-3 整合 2026-12-12；
  // 批准草案 c19-c27 的 c26/c27 段，GATE-RECORD「预裁落地」两份草案 p6（Q1–Q13）批准，
  // 按起草者建议的取舍：Q9 泛化示例 / Q10 level:1 / Q11 单状态 / Q12 neutral / Q13 副标题
  // 对账侧保留原文、产品模式不显示归 8b-4） ----------------
  // 两态 designSetup 只需 openSup（放出规则承担显隐——两侧同一条生成切片 s22-sup.css）。
  // visibleOnly 同族现行写法（补稿状态全带）。data-sup 由 DesignFixturePage 的 useSupState
  // override 按 URL 状态名如实写（c19-editor-* 同款）。App 侧载体 = PluginNodeSupState /
  // StatsSupState（sup-01 迁入段逐字经 PanePortal 进常驻容器，CliState 同款；StatsSurface /
  // ProjectLayer 产品代码零触碰——10a 补稿先例：组件先行只进固定装置，产品通道随 8b-4 接线）。
  {
    // L1 工具格第二个虚线插件节点「Docs」（plugin:docs，a1，Q9；SUPS {level:1}——Q10 起草者
    // 建议：工具节点的呈现面在 L1 工具格，c24-l1 / c18-l1 同族先例）。root 取 '#l1'（草案预注
    // 的建议 root '#l1Tools' 不取：#l1Tools 在 App 侧随 openProject 驱动之后才由 ProjectLayer
    // 挂载，openApp 的比对根检查在驱动前跑会踩空；取草案 intro「同时兼容整画布」的同族放大
    // 口径 '#l1'——#l1 整层两侧同构已由 c18-l1 root '#l1' 实证，比对立账面严格更大、非放宽）。
    // 放出规则与 c01-cli 同款（#l1Tools .tool-node.sup）——sup-01 工具格的 CLI sup 节点同被
    // 该规则放出，两侧同 7 节点序列（5 固定 + cli.sup + docs.sup）。App 侧 = openProject 走
    // L1 稳定态（c18-l1 同款纪律）+ supCli（CLI 节点随 c26 挂载）+ PluginNodeSupState（末位）。
    // interact 同 c18-l1：sup-01 的 #l1 静态标记带手摆 transform-origin（8% 27.7359%），两侧
    // 归一到产品的 50% 40%（App 侧同值写 = no-op）。
    id: 'c26-plugin-node', sizes: ['expanded', 'medium', 'compact'], root: '#l1',
    designUrl: SUP01_URL, designSetup: "openSup('c26-plugin-node');", visibleOnly: true,
    interact: "document.getElementById('l1').style.transformOrigin='50% 40%';",
  },
  {
    // Stats 面单状态（Q11 单状态先行：源横幅 + 正常态 + 加载/兜底对照同屏；Q12 横幅 neutral
    // 变体 / Q13 副标题保留原文——产品模式不显示「数值为示意」的裁决归 8b-4 产品接线）。
    // root 取草案 data-note 预注 '#pane-stats'（三档；#pane-stats 是 ImmersiveLayer 常驻容器，
    // openApp 比对根检查无时序问题）。对照块在首屏折叠线之下不做 scrollIntoView，两侧定格
    // scrollTop 0（9b-甲 同款口径）。App 侧 = openTool('stats') 走 L0 稳定态（l0.stats 同款
    // 纪律）+ StatsSupState（sup-01 pane-stats 迁入段逐字，基座面与 StatsState 的 SSOT 字面量
    // 同源；l0.stats 既有对账零触碰）。
    id: 'c27-stats-source', sizes: ['expanded', 'medium', 'compact'], root: '#pane-stats',
    designUrl: SUP01_URL, designSetup: "openSup('c27-stats-source');", visibleOnly: true,
  },
];
