// src/m3x/tests/chatMsgActions.test.tsx —— 任务 5.8：消息动作（MsgActions）与 /cost 对话框
// （CostDialog）的 jsdom 半边。期望 DOM 从 design-X1-refine-412.html 逐字手抄：
//   msg-actions 两钮 L1193–1194（copy JS L2430–2432 的语义：md/text 两格式 + 反馈）；
//   #dlgCost L1715–1726（.dlg 子树五行 set-row + 关闭钮）。
// 逻辑消费（子计划 Interfaces）：MessageCopyControl 的复制/格式逻辑与 copied 态（2s 超时）、
// copyTextToClipboard；Esc 由 DialogLayer 在 capture 相位先拦并经状态关闭（第 3 期裁定用例同款：
// keyboard.test 的 StateHeldConfirm 同款，重渲染/重挂载不复活）——p5 容器已迁 DialogLayer
//（集成收口批 CP5 议程⑨），键盘链④的 onDialogClose 在对话框开着时收不到。
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { Composer } from '@/m3x/chat/composer/Composer'
import { CostDialog } from '@/m3x/chat/CostDialog'
import { MsgActions } from '@/m3x/chat/MsgActions'
import { installKeyboard } from '@/m3x/shell/keyboard'
import { copyTextToClipboard } from '@/shared/utils'

// copyTextToClipboard 是复制成功的信号源：按用例钉返回值（逻辑层原样，不 mock 实现）。
vi.mock('@/shared/utils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  copyTextToClipboard: vi.fn(),
}))

// —— design-X1-refine-412.html L1193–1194（.msg-actions 静息 innerHTML，原样手抄）——
const SSOT_MSG_ACTIONS_HTML = `
<div class="msg-actions">
  <button class="icon-btn small" data-copy="md" title="复制 Markdown" aria-label="复制 Markdown"><svg class="ic s16"><use href="#i-copy"/></svg></button>
  <button class="icon-btn small" data-copy="text" title="复制纯文本" aria-label="复制纯文本"><svg class="ic s16"><use href="#i-check"/></svg></button>
</div>
`;

// —— design-X1-refine-412.html L1716–1725（#dlgCost 的 .dlg 子树，原样手抄）——
const SSOT_COST_DLG_HTML = `
<div class="dlg" role="dialog" aria-modal="true" aria-label="会话用量">
  <h3>/cost · 本会话用量</h3>
  <div class="dlg-body" style="margin-top:8px;display:flex;flex-direction:column;gap:8px">
    <div class="set-row"><span class="rt"><span class="rn">输入 tokens</span></span><b class="mono">8,214</b></div>
    <div class="set-row"><span class="rt"><span class="rn">输出 tokens</span></span><b class="mono">4,187</b></div>
    <div class="set-row"><span class="rt"><span class="rn">缓存命中</span></span><b class="mono">61%</b></div>
    <div class="set-row"><span class="rt"><span class="rn">上下文窗口</span></span><b class="mono">160k（VITE_CONTEXT_WINDOW 默认）</b></div>
    <div class="set-row"><span class="rt"><span class="rn">费用合计</span></span><b class="mono" style="color:var(--primary)">$0.08</b></div>
  </div>
  <div class="dlg-actions"><button class="btn btn-filled sm" data-dlg-close>关闭</button></div>
</div>
`;

/** 与 chatComposer.test 同族的序列化口径：元素逐个展开、属性全量带 name=value 排序、文本孩子
    合并去空白。type=button 按 DOM 序列化卫生属性口径排除（批 5 P3-2：与 V-31 同源但机制面不同，
    GATE-RECORD 归期 5 收尾时以独立名字登记）——ui/Menu 家族与 Btn 的 React 卫生属性，SSOT 的
    button 无 type、行为等价。 */
const serialize = (el: Element): string => {
  const parts: string[] = [];
  const walk = (node: Element): void => {
    const attrs = [...node.attributes]
      .filter((a) => !(node.tagName === 'BUTTON' && a.name === 'type' && a.value === 'button'))
      .map((a) => `${a.name}=${a.value}`).sort().join(' ');
    parts.push(`<${node.tagName.toLowerCase()}${attrs ? ' ' + attrs : ''}>`);
    const own = [...node.childNodes].filter((n) => n.nodeType === 3)
      .map((n) => (n.nodeValue ?? '').replace(/\s+/g, ' ')).join('').trim();
    if (own) parts.push(`"${own}"`);
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) walk(child as Element);
    }
    parts.push(`</${node.tagName.toLowerCase()}>`);
  };
  walk(el);
  return parts.join('');
};

const hand = (html: string): string => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return serialize(host.firstElementChild!);
};

const rendered = (jsx: React.ReactElement, sel?: string): string => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(jsx);
  return serialize(sel ? host.querySelector(sel)! : host.firstElementChild!);
};

const MD_DEMO = '收到。先看一下 `StreamingMarkdown` 的渲染路径，定位每次全量重渲染的位置。';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.mocked(copyTextToClipboard).mockReset();
});

// ---------------- 静息 DOM 契约 ----------------

test('MsgActions 静息 DOM 与 SSOT L1193–1194 手抄逐树相等（data-copy 两钮、title/aria 逐字）', () => {
  expect(rendered(<MsgActions md={MD_DEMO} />)).toBe(hand(SSOT_MSG_ACTIONS_HTML));
});

test('CostDialog DOM 与 SSOT L1716–1725 手抄逐树相等（role/aria、五行 set-row、契约内联、关闭钮）', () => {
  // 比对 .dlg 子树（parity 状态 ov.cost 的比对根同口径：#dlgCost .dlg）
  expect(rendered(<CostDialog open />, '.dlg')).toBe(hand(SSOT_COST_DLG_HTML));
  // 层壳：open → .dialog-layer.open（状态持有），scrim 带契约 data-dlg-close
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<CostDialog open />);
  expect(host.firstElementChild!.className).toBe('dialog-layer open');
  expect(host.querySelector('.dlg-scrim')!.getAttribute('data-dlg-close')).toBe('');
});

// ---------------- copied 态（2s 复位） ----------------

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

test('复制成功（md）：按钮进 copied 态——title/aria 换「已复制 Markdown」（SSOT snack 文案逐字）、icon 换 #i-check', async () => {
  vi.mocked(copyTextToClipboard).mockResolvedValue(true);
  const { container } = render(<MsgActions md={MD_DEMO} />);
  await act(async () => { fireEvent.click(container.querySelector('[data-copy="md"]')!); });
  expectCopied(container, 'md', '已复制 Markdown');
  // 复制载荷 = md 原文
  expect(vi.mocked(copyTextToClipboard).mock.calls[0]?.[0]).toStrictEqual(MD_DEMO);
});

test('copied 态 2s 复位（MessageCopyControl 的 COPY_SUCCESS_TIMEOUT_MS 同值）：title/aria 与 icon 都回静息', async () => {
  vi.mocked(copyTextToClipboard).mockResolvedValue(true);
  const { container } = render(<MsgActions md={MD_DEMO} />);
  await act(async () => { fireEvent.click(container.querySelector('[data-copy="md"]')!); });
  expectCopied(container, 'md', '已复制 Markdown');
  await act(async () => { vi.advanceTimersByTime(2000); });
  expect(renderedOf(container), '2s 后整树回静息（与手抄逐树相等）').toBe(hand(SSOT_MSG_ACTIONS_HTML));
});

test('复制失败（copyTextToClipboard=false）：不进 copied 态', async () => {
  vi.mocked(copyTextToClipboard).mockResolvedValue(false);
  const { container } = render(<MsgActions md={MD_DEMO} />);
  await act(async () => { fireEvent.click(container.querySelector('[data-copy="md"]')!); });
  expect(renderedOf(container)).toBe(hand(SSOT_MSG_ACTIONS_HTML));
});

test('复制成功（text）：载荷经纯文本转换（反引号剥离）、title 换「已复制纯文本」', async () => {
  vi.mocked(copyTextToClipboard).mockResolvedValue(true);
  const { container } = render(<MsgActions md={MD_DEMO} />);
  await act(async () => { fireEvent.click(container.querySelector('[data-copy="text"]')!); });
  expect(vi.mocked(copyTextToClipboard).mock.calls[0]?.[0]).toBe('收到。先看一下 StreamingMarkdown 的渲染路径，定位每次全量重渲染的位置。');
  expectCopied(container, 'text', '已复制纯文本');
});

// ---------------- copy-seg 格式段（MessageCopyControl 的格式选择移植） ----------------

test('copy-seg（formatPicker）：入口钮「选择复制格式」开段（.copy-seg.show 两格式），选纯文本复制并关段', async () => {
  vi.mocked(copyTextToClipboard).mockResolvedValue(true);
  const { container } = render(<MsgActions md={MD_DEMO} formatPicker />);
  const trigger = () => container.querySelector('[data-format-picker]')!;
  await act(async () => { fireEvent.click(trigger()); });
  const seg = container.querySelector('.copy-seg.show');
  if (!seg) throw new Error('段开（.copy-seg.show 在场）');
  // 静息两钮不进段；段内两格式（产品 i18n copyAsMarkdown/copyAsText 的 zh 文案逐字）
  expect([...seg.querySelectorAll('button')].map((b) => b.textContent)).toStrictEqual(['复制为 Markdown', '复制为纯文本']);
  await act(async () => { fireEvent.click(seg.querySelectorAll('button')[1]); });
  expect(vi.mocked(copyTextToClipboard).mock.calls[0]?.[0]).toBe('收到。先看一下 StreamingMarkdown 的渲染路径，定位每次全量重渲染的位置。');
  expectCopied(container, 'text', '已复制纯文本');
  expect(container.querySelector('.copy-seg'), '选择后段关闭').toBeNull();
});

test('copy-seg：选 Markdown 复制 md 原文并关段；段外点击关段（MessageCopyControl 的 outside 同款）', async () => {
  vi.mocked(copyTextToClipboard).mockResolvedValue(true);
  const { container } = render(<MsgActions md={MD_DEMO} formatPicker />);
  await act(async () => { fireEvent.click(container.querySelector('[data-format-picker]')!); });
  const seg = container.querySelector('.copy-seg.show')!;
  await act(async () => { fireEvent.click(seg.querySelectorAll('button')[0]); });
  expect(vi.mocked(copyTextToClipboard).mock.calls[0]?.[0]).toStrictEqual(MD_DEMO);
  expectCopied(container, 'md', '已复制 Markdown');
  expect(container.querySelector('.copy-seg')).toBeNull();
  // 再开段，document mousedown 落在段外 → 关（不动 copied 态）
  await act(async () => { fireEvent.click(container.querySelector('[data-format-picker]')!); });
  expect(container.querySelector('.copy-seg.show')).toBeTruthy();
  await act(async () => { fireEvent.mouseDown(document.body); });
  expect(container.querySelector('.copy-seg'), 'outside 关段').toBeNull();
});

// ---------------- tokenChip / 斜杠 /cost 菜单项 → #dlgCost ----------------

// 与产品接线同形的组合（接线层持有 open 状态；Composer 的两个入口回调都汇到 setCostOpen）：
const CostWiring = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Composer onShowCost={() => setOpen(true)} onPickCommand={(c) => { if (c.cost) setOpen(true) }} />
      <CostDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
};

test('tokenChip 点击开 #dlgCost（SSOT L2553 语义），scrim/关闭钮经状态关闭（关后不在 DOM）', async () => {
  const h = render(<CostWiring />);
  await act(async () => { fireEvent.click(document.getElementById('tokenChip')!); });
  expect(document.querySelector('#dlgCost')!.classList.contains('open'), 'tokenChip → dlg 开').toBeTruthy();
  await act(async () => { fireEvent.click(document.querySelector('#dlgCost .dlg-scrim')!); });
  expect(document.getElementById('dlgCost'), 'scrim → 状态关闭（open=false 不渲染）').toBeNull();
  await act(async () => { fireEvent.click(document.getElementById('tokenChip')!); });
  await act(async () => { fireEvent.click(document.querySelector('#dlgCost [data-dlg-close].btn')!); });
  expect(document.getElementById('dlgCost'), '关闭钮 → 状态关闭（open=false 不渲染）').toBeNull();
  void h;
});

test('/cost 菜单项（data-cost）开 #dlgCost（SSOT L2555–2558 语义）：斜杠菜单经 anchor 开合后点 /cost', async () => {
  render(<CostWiring />);
  await act(async () => { fireEvent.click(document.getElementById('btnSlash')!); });
  expect(document.getElementById('slashMenu')!.classList.contains('open'), '前置：菜单开').toBeTruthy();
  await act(async () => { fireEvent.click(document.querySelector('#slashMenu [data-cost]')!); });
  expect(document.querySelector('#dlgCost')!.classList.contains('open'), '/cost 菜单项 → dlg 开').toBeTruthy();
});

// ---------------- Esc 由 DialogLayer capture 先拦（第 3 期裁定用例同款：重渲染/重挂载不复活） ----------------

const noop = () => {};

// 与真实壳同形的对话框持有者：open 状态在持有者组件里（App 里是 useDialogs 的 'cost' 类，
// 对话框祖先、不随对话框重挂载），dialogKey 变化单独重挂对话框子树；DialogLayer 在 capture 相位
// 先拦 Esc 并 stopPropagation——键盘链④的 onDialogClose 在对话框开着时收不到。
const StateHeldCost = ({ onDialogClose, dialogKey }: { onDialogClose: () => void; dialogKey: string }) => {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const uninstall = installKeyboard({
      onPalette: noop, onTermNew: noop, onTermSearch: noop, onTermSearchClose: noop, toCanvas: noop, backToL1: noop,
      onDialogClose: () => { onDialogClose() },
      onIndicatorStop: noop,
      onPaletteClose: noop, onScrLoginEsc: noop,
    });
    return uninstall;
  }, [onDialogClose]);
  return <CostDialog key={dialogKey} open={open} onClose={() => setOpen(false)} />;
};

test('Esc 关 #dlgCost：DialogLayer capture 先拦（键盘链 onDialogClose 收不到）且经状态关闭——重渲染/重挂载不复活，已关再 Esc 不重复', async () => {
  const onDialogClose = vi.fn();
  const h = render(<StateHeldCost onDialogClose={onDialogClose} dialogKey="a" />);
  expect(document.querySelector('#dlgCost')!.classList.contains('open'), '前置：对话框开着').toBeTruthy();

  // keydown 是原生监听（不走 React 合成事件），setOpen 的提交用 act 冲刷
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(onDialogClose.mock.calls.length, 'DialogLayer capture 先拦（stopPropagation）——键盘链④收不到').toBe(0);
  expect(document.getElementById('dlgCost'), '对话框关闭（open=false 不渲染）').toBeNull();

  // 强制重渲染：状态已关，不复活
  await act(async () => { h.rerender(<StateHeldCost onDialogClose={onDialogClose} dialogKey="a" />); });
  expect(document.getElementById('dlgCost'), '重渲染后不复活').toBeNull();

  // 重挂载对话框子树（key 变化）：持有它的状态已关，不复活
  await act(async () => { h.rerender(<StateHeldCost onDialogClose={onDialogClose} dialogKey="b" />); });
  expect(document.getElementById('dlgCost'), '重挂载后不复活').toBeNull();

  // 已关之后 Esc 落空：链上没有可关的层（DialogLayer 的 capture 也已随 open=false 摘除），不重复派发
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(onDialogClose.mock.calls.length).toBe(0);
});

// ---------------- 工具 ----------------

const renderedOf = (container: HTMLElement): string => serialize(container.firstElementChild!);

const expectCopied = (container: HTMLElement, format: 'md' | 'text', copiedText: string): void => {
  const btn = container.querySelector(`[data-copy="${format}"]`)!;
  expect(btn.getAttribute('title'), `title → ${copiedText}`).toBe(copiedText);
  expect(btn.getAttribute('aria-label'), 'aria-label 同步').toBe(copiedText);
  expect(btn.querySelector('use')!.getAttribute('href'), 'copied 态 icon = #i-check').toBe('#i-check');
};
