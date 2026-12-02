/// <reference types="node" />
// tests/design-parity/states.ts
import type { Size } from '../../src/m3x/shell/CanvasRoot';
import type { M3xTheme } from '../../src/m3x/theme';
import { SUP01_URL } from './harness';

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
    id: 'l0.chat.menu-model', sizes: ['expanded', 'medium', 'compact'], root: '.comp-tools .anchor:has(#modelChip)',
    designSetup: 'openNode(PROJECTS[0].sessions[0], PROJECTS[0], true);',
    interact: "document.querySelector('#modelMenu').classList.add('open'); document.querySelector('#modelChip').setAttribute('aria-expanded', 'true');",
    w3Blocked: {
      // 固定装置的工具条里目前只有这一个 chip，它落在行首（设计稿里它前面还有斜杠 / 附件 / Token / 权限四个 chip，靠右）；
      // medium 档下两侧的 chip 与菜单横向位置不同，裁剪区不一致。整条工具条随第 5 期的 composer 进来后解除。
      medium: '工具条的其余 chip 尚未移植（任务 5.7），模型 chip 两侧横向位置不同，裁剪区不一致',
    },
  },
  {
    // 删除确认对话框（SSOT L1671–1678）。只比 .dlg：遮罩是半透明的，它背后是尚未移植的画布内容。
    id: 'ov.confirm', sizes: ['expanded', 'medium', 'compact'], root: '#dlgConfirm .dlg',
    designSetup: "openDlg('#dlgConfirm');",
  },
  {
    // 星座世界（renderWorld 的移植）。init() 启动即 renderWorld（SSOT L2895-2896），harness 的
    // setSize 后两侧都停在 L2，无需 setup/interact；顶栏与星尘在根隔离后不计入（前者只为占住
    // #l2 的文档流，expanded 档 #world 的盒子从顶栏之下开始）。
    // medium 档 #world 本就 display:none（SSOT L206，让位轨道视图，两侧一致）：isolateRoot 对
    // 全隐藏的根回退整幅内容框，两侧都是全透明截图，W3 记 0。
    id: 'l2.world', sizes: ['expanded', 'medium', 'compact'], root: '#world',
  },
  {
    // 第一个节点的展开菜单（SSOT bindNode L1938-1966，任务 5）。SSOT 无打开菜单的全局函数，
    // 两侧用同一段 interact 呈现展开态（与 l0.chat.menu-model 同款写法，states.ts 既有注释）。
    id: 'l2.node-menu', sizes: ['expanded', 'medium', 'compact'],
    root: '#world .node:first-of-type',   // 第一个节点的菜单
    interact: "const n=document.querySelector('#world .node'); n.querySelector('.node-more').setAttribute('aria-expanded','true'); n.querySelector('[data-nodemenu]').classList.add('open');",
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
    // interact 归一三处（两侧同段执行，App 侧同值/同目标为 no-op 或终值）：① bubbleDemoBtn 文案
    // （DEV-012，同 l0.shell）；② #l0 的 transform-origin——产品的 openNode 按节点位置算 origin
    // （zoomShow），sup-01 的 #l0 静态标记没有内联 origin（CSS 默认 50% 50%），过渡结束后
    // transform 已归零、origin 只进骨架/指纹，两侧归一到 50% 50%；③ .comp-tools 的基线漂移——
    // sup-01 把这条 SSOT 基线规则改成了 overflow-x:auto;scrollbar-width:none（它的注释自称
    // 「其余 CSS 从 SSOT 原样切出」，这条是例外，未经 §5.2 协议），产品切片走 SSOT。两侧注入
    // SSOT 的规则值归一（产品侧注入同值 = no-op），不改补稿件、不改切片。
    id: 'c24-chat', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c24-chat');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st);",
    exempt: ['DEV-012'],
  },
  {
    // 同 c24-chat：bubbleDemoBtn 文案（DEV-012）、#l0 transform-origin、.comp-tools 基线漂移归一。
    id: 'c24-transcript', sizes: ['expanded', 'medium', 'compact'], root: '#canvas',
    designUrl: SUP01_URL, designSetup: "openSup('c24-transcript');", visibleOnly: true,
    interact: "const b=document.querySelector('#bubbleDemoBtn'); const t=[...b.childNodes].find((n)=>n.nodeType===3); if(t)t.textContent='缩为气泡'; document.getElementById('l0').style.transformOrigin='50% 50%'; const st=document.createElement('style'); st.textContent='.comp-tools{overflow-x:visible;scrollbar-width:auto}'; document.head.appendChild(st);",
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
  // 直出同一份字面量；交互行为（过滤/排序/方向/刷新/Load 流程/Issue 对话框三字段回填，L2693-2718）
  // 是动态路径，不进静态对账——由 src/m3x/tests/boardPane.test.tsx 钉住。
  // 落位裁定（batch5 简报）：ov.issue 由本批在 states.ts 单注册；#dlgIssue 的最小对话框落
  // src/m3x/tools/board/IssueDialog.tsx（不进 overlays/**——该目录归 p7；p7 的 7.1/7.3 进来后
  // 由集成者并轨迁文件）。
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
  {
    // Issue 详情对话框（SSOT L1702-1712）。只比 .dlg：遮罩是半透明的（ov.confirm 同款口径）；
    // 固定装置经 BoardState 的 demo.issueOpen 直出 .open（designSetup 的 openDlg 同态）。
    id: 'ov.issue', sizes: ['expanded', 'medium', 'compact'], root: '#dlgIssue .dlg',
    designSetup: "openTool('board', PROJECTS[0]); openDlg('#dlgIssue');",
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
];
