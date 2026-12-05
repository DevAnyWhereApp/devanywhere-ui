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
    // /cost 会话用量对话框（SSOT L1715–1726，第 7 期任务 3）。设计侧静态稿五行 set-row 已烙在标记里；
    // App 侧 fixture 喂同值演示数据（states.tsx CostState）。只比 .dlg（ov.confirm 同款口径）。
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
    id: 'ov.palette', sizes: ['expanded', 'medium', 'compact'], root: '#searchview',
    designSetup: 'togglePalette(true);',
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
];
