/// <reference types="node" />
// tests/design-parity/states.ts
import type { Size } from '../../src/m3x/shell/CanvasRoot';
import type { M3xTheme } from '../../src/m3x/theme';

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
];
