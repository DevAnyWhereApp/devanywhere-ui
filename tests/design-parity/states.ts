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
    // 顶栏裁剪区的底部 4 行（y=56–59）被 412 专项层的星座图鉴顶边占据（--surf-low 底色）；
    // 图鉴随世界渲染移植（任务 3.2）与轨道条（任务 8.1）到位后解除挂起。
    w3Blocked: { compact: '顶栏背后是尚未移植的星座图鉴 / 轨道条（任务 3.2、8.1）' },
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
];
