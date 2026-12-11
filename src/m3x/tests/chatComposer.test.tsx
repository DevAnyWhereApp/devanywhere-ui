// src/m3x/tests/chatComposer.test.tsx —— Composer 全套（任务 5.7）的 jsdom 半边：
// ① DOM 逐字：renderToStaticMarkup(<Composer 演示 props/>) 与 SSOT design-X1-refine-412.html
//    L1259–1340 的 .composer 全区手抄相等（comp-top 插槽由 QueueCard/PermCard/AttachRow 真实
//    组件挂出——chatQueue/chatPerm 已逐字对过它们）；compact 两行布局靠切片 order 规则
//    （s21-x1r412.css L954–963 同源），组件零内联 order/布局样式。
// ② 键盘四条（判据点名各一测）：经真实 useChatComposerState 的 handleKeyDown 原样接出到 #ta
//    （组件只做 DOM 接线、不复制/不改写规则）——Tab 循环权限模式、Ctrl/Cmd+Enter 发送、
//    Shift+Enter 换行不发送、输入法合成中 Enter 守卫。既有逻辑层测试
//    composerSoftKeyboardEnter / composerPermissionMenuYolo / composerToolsSettingsResolution
//    不动全绿是判据的另一半。
// ③ chips 菜单走 ui/Menu 的 .menu.open 约定（class-即-状态，Esc ① 可关；点它锚先关排它；
//    点 .anchor 外全关——SSOT L2578–2593 的 anchor 通用绑定语义）；sendBtn/定时/斜杠/附件/
//    Token/权限六入口回调派发（snack/dlg 等归接线层——PermCard 纪律）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { Composer } from '@/m3x/chat/composer/Composer';
import { AttachRow } from '@/m3x/chat/queue/AttachRow';
import { PermCard } from '@/m3x/chat/perm/PermCard';
import { QueueCard } from '@/m3x/chat/queue/QueueCard';
import { installKeyboard } from '@/m3x/shell/keyboard';
import { useChatComposerState } from '@/modules/chat/hooks/useChatComposerState';
import { resetChatDrafts } from '@/shared/chatDrafts';
import type { PermissionMode, Project, ProjectSession } from '@/shared/types';

afterEach(cleanup);

// —— design-X1-refine-412.html L1259–1340（.composer 全区静息态原样手抄）——
// W1-e 小批③（2026-12-12）：inputcard 自本批起包进常显 .c14-input-anchor 容器（sup-01 集成
// 措施「C14 两弹层的定位锚」落进产品 Composer——GATE-RECORD「批 10d 收口」P1-1 的撤除条件即
// 「C14 产品接线批落进产品 Composer」；states.ts c24-chat 注释④同文）。手抄在 SSOT L1259–1340
// 基础上仅加这一层 position:relative;width:100% 的包裹 div（对既有 DOM 逐字零改动，inputcard
// 子树原样），非 SSOT 基线漂移——申报见 lane5-report-w1e-b3 §五。
const SSOT_COMPOSER_HTML = `
<div class="composer" id="composer">
  <div class="comp-top" id="compTop">
    <div class="steer-slot" id="steerArea"></div>
    <div class="qcard" id="qcard"><svg class="ic s18" style="color:var(--on-surface-var)"><use href="#i-clock"/></svg><span class="qc-t"><span class="qc-msg" id="qMsg">排队中 · 修复 Chat 流式 Markdown 抖动（续）</span></span><button class="icon-btn small" id="qSteer" title="转向：插话打断当前回合" aria-label="转向"><svg class="ic s16"><use href="#i-bolt"/></svg></button></div>
    <div class="permcard" id="permPending" style="display:none">
      <div class="perm-head">
        <span class="perm-ic"><svg class="ic"><use href="#i-shield-alert"/></svg></span>
        <span style="flex:1;min-width:0"><span class="perm-t">Bash 命令请求权限</span><span class="perm-d">npm run bench -- --save <span class="rulechip">规则：Bash(npm run *)</span></span></span>
        <button class="perm-x" data-perm-toggle aria-expanded="false">查看工具输入<svg class="ic s16"><use href="#i-down"/></svg></button>
      </div>
      <div class="perm-input" id="permInput">{"command":"npm run bench -- --save","cwd":"…/devanywhere-ui","timeout":120000}</div>
      <div class="perm-actions">
        <button class="btn btn-text" data-perm="deny">Deny</button>
        <button class="btn btn-outlined sm" data-perm="once">Allow once</button>
        <button class="btn btn-filled sm" data-perm="remember">Allow &amp; remember</button>
      </div>
    </div>
    <div class="att-row" id="attRow" style="display:none">
      <span class="chip x">src/fixture/stream.json<button class="cx" aria-label="移除附件"><svg class="ic s14"><use href="#i-close"/></svg></button></span>
    </div>
  </div>
  <div class="c14-input-anchor">
  <div class="inputcard">
    <textarea id="ta" name="chatInput" placeholder="继续这个会话…（空输入点发送 = 演示回合）" aria-label="消息输入"></textarea>
    <div class="comp-tools">
      <div class="splitbtn">
        <button class="sb-main" id="sendBtn" aria-label="发送（空输入触发演示回合）"><svg class="ic"><use href="#i-send"/></svg></button>
        <div class="anchor" style="display:flex">
          <button class="sb-arrow" id="sbArrow" aria-expanded="false" aria-label="定时发送"><svg class="ic"><use href="#i-down"/></svg></button>
          <div class="menu up right" id="schedMenu" style="min-width:190px">
            <div class="menu-label">定时发送</div>
            <button class="mi" data-sched="10 秒后发送"><svg class="ic"><use href="#i-clock"/></svg><span class="mi-t">10 秒后</span></button>
            <button class="mi" data-sched="30 秒后发送"><svg class="ic"><use href="#i-clock"/></svg><span class="mi-t">30 秒后</span></button>
            <button class="mi" data-sched="1 分钟后发送"><svg class="ic"><use href="#i-clock"/></svg><span class="mi-t">1 分钟后</span></button>
            <button class="mi" data-sched="自定义时间"><svg class="ic"><use href="#i-edit"/></svg><span class="mi-t">自定义时间…</span></button>
          </div>
        </div>
      </div>
      <div class="anchor">
        <button class="tchip" id="btnSlash" aria-expanded="false" aria-label="斜杠命令"><svg class="ic"><use href="#i-slash"/></svg><span class="nbadge">12</span></button>
        <div class="menu up" id="slashMenu">
          <div class="menu-label">斜杠命令 · 12</div>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/compact<span class="mi-sub">压缩上下文</span></span></button>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/model<span class="mi-sub">切换模型</span></span></button>
          <button class="mi" data-cost><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/cost<span class="mi-sub">本会话用量与费用</span></span></button>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/status<span class="mi-sub">连接与版本</span></span></button>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/help<span class="mi-sub">全部命令</span></span></button>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/init<span class="mi-sub">初始化项目记忆</span></span></button>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/review<span class="mi-sub">评审当前变更</span></span></button>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/memory<span class="mi-sub">项目记忆</span></span></button>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/mcp<span class="mi-sub">MCP 服务器</span></span></button>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/agents<span class="mi-sub">子智能体</span></span></button>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/hooks<span class="mi-sub">生命周期钩子</span></span></button>
          <button class="mi"><svg class="ic"><use href="#i-slash"/></svg><span class="mi-t">/pr-comments<span class="mi-sub">拉取 PR 评论</span></span></button>
        </div>
      </div>
      <button class="tchip" id="btnAttach" aria-label="添加附件"><svg class="ic"><use href="#i-clip"/></svg></button>
      <button class="tchip" id="tokenChip" title="已用量 12.4k · 点击打开 /cost"><svg class="ic"><use href="#i-token"/></svg><span>12.4k</span></button>
      <div class="anchor">
        <button class="tchip ton" id="modelChip" aria-expanded="false" title="模型"><svg class="ic s16"><use href="#i-claude"/></svg><span id="modelChipTxt">sonnet-4-5</span><svg class="ic s14"><use href="#i-down"/></svg></button>
        <div class="menu up right" id="modelMenu">
          <div class="menu-label">模型（Provider：Claude）</div>
          <button class="mi sel" data-model="sonnet-4-5"><svg class="ic"><use href="#i-claude"/></svg><span class="mi-t">claude-sonnet-4-5<svg class="ic ck"><use href="#i-check"/></svg></span></button>
          <button class="mi" data-model="opus-4-1"><svg class="ic"><use href="#i-claude"/></svg><span class="mi-t">claude-opus-4-1<svg class="ic ck"><use href="#i-check"/></svg></span></button>
          <button class="mi" data-model="haiku-4-5"><svg class="ic"><use href="#i-claude"/></svg><span class="mi-t">claude-haiku-4-5<svg class="ic ck"><use href="#i-check"/></svg></span></button>
          <div class="menu-sep"></div>
          <div class="menu-label">推理力度</div>
          <button class="mi sel" data-effort="medium"><svg class="ic"><use href="#i-bolt"/></svg><span class="mi-t">medium<svg class="ic ck"><use href="#i-check"/></svg></span></button>
          <button class="mi" data-effort="high"><svg class="ic"><use href="#i-bolt"/></svg><span class="mi-t">high<svg class="ic ck"><use href="#i-check"/></svg></span></button>
        </div>
      </div>
      <div class="anchor">
        <button class="tchip" id="permChip" aria-expanded="false" title="权限模式（按 Provider 下发）"><svg class="ic s16"><use href="#i-shield"/></svg><span id="permChipTxt">default</span><svg class="ic s14"><use href="#i-down"/></svg></button>
        <div class="menu up right" id="permMenu">
          <div class="menu-label">权限模式 · Claude 5 项</div>
          <button class="mi sel" data-mode="default"><span class="mi-t">default<svg class="ic ck"><use href="#i-check"/></svg></span></button>
          <button class="mi" data-mode="acceptEdits"><span class="mi-t">acceptEdits<svg class="ic ck"><use href="#i-check"/></svg></span></button>
          <button class="mi" data-mode="plan"><span class="mi-t">plan<svg class="ic ck"><use href="#i-check"/></svg></span></button>
          <button class="mi" data-mode="bypassPermissions"><span class="mi-t">bypassPermissions<svg class="ic ck"><use href="#i-check"/></svg></span></button>
        </div>
      </div>
      <span class="gap"></span>
    </div>
  </div>
  </div>
</div>
`;

/** 与对账 harness skeleton 同族的序列化口径：元素逐个展开；同一元素的文本孩子合并、
    空白归一后整体去首尾（skeleton 的 own 同款）；属性全量带 name=value 排序。
    type=button 按 V-31「SSOT 有意形态」口径排除：它是 ui/Menu 家族（MenuItem/ModelMenuAnchor，
    menu-model 对账既批准的 DOM）与 React 组件的卫生属性——SSOT 的 button 无 type、浏览器缺省
    submit、composer 里无 form，两者行为等价；车道自己的 chip 照 QueueCard 先例不加 type。 */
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

const parse = (html: string): Element => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host;
};

/** 首个差异点的上下文（harness firstDiff 同款思路），避免整棵树淹没断言输出。 */
const firstDiffContext = (a: string, b: string): string => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) return `…${a.slice(Math.max(0, i - 60), i + 60)}\n…${b.slice(Math.max(0, i - 60), i + 60)}`;
  }
  return '';
};

const assertSameTree = (html: string, ssotHtml: string, label: string): void => {
  const got = serialize(parse(html));
  const want = serialize(parse(ssotHtml));
  expect(got, `${label} DOM 与 SSOT 手抄不等：\n${firstDiffContext(got, want)}`).toBe(want);
};

// comp-top 插槽的演示内容：任务 5.4/5.5 的真实组件挂（SSOT L1261–1276 的静态标记由它们逐字产出，
// chatQueue ①⑥⑦ 与 chatPerm ① 已分别对过）；steer-slot 是空位（SSOT 同款）。
const DEMO_COMP_TOP = (
  <>
    <div className="steer-slot" id="steerArea" />
    <QueueCard message="排队中 · 修复 Chat 流式 Markdown 抖动（续）" />
    <PermCard
      title="Bash 命令请求权限"
      description="npm run bench -- --save"
      rule="规则：Bash(npm run *)"
      input='{"command":"npm run bench -- --save","cwd":"…/devanywhere-ui","timeout":120000}'
    />
    <AttachRow attachments={['src/fixture/stream.json']} />
  </>
);

// ---------------- ① DOM 逐字（SSOT L1259–1340） ----------------

test('Composer 演示态 DOM 逐字等于 SSOT L1259–1340（comp-top 由真实组件挂出）', () => {
  const html = renderToStaticMarkup(<Composer compTop={DEMO_COMP_TOP} />);
  assertSameTree(html, SSOT_COMPOSER_HTML, 'Composer');
});

test('comp-tools 零内联布局样式（compact 两行靠切片 order 规则，组件不加 order/样式）', () => {
  render(<Composer compTop={DEMO_COMP_TOP} />);
  const tools = document.querySelector('#composer .comp-tools') as HTMLElement;
  expect(tools.style.length, '.comp-tools 不带内联样式').toBe(0);
  // 契约内联样式只有两处：splitbtn 的内层 anchor display:flex 与 schedMenu min-width（SSOT 逐字）
  const styled = [...tools.querySelectorAll<HTMLElement>('*')].filter((el) => el.style.length > 0);
  expect(styled.map((el) => el.id || el.className)).toStrictEqual(['anchor', 'schedMenu']);
  expect(styled[0].style.display).toBe('flex');
  expect(styled[1].style.minWidth).toBe('190px');
  // 切片的 order 规则只在 compact 生效（L954–963）：DOM 序即 SSOT 静息序，切片重排成两行
  const order = [...tools.children].map((el) => el.id || el.className);
  expect(
    order,
    'comp-tools 子节点 DOM 序 = splitbtn、slash anchor、attach、token、model anchor、perm anchor、gap',
  ).toStrictEqual(
    ['splitbtn', 'anchor', 'btnAttach', 'tokenChip', 'anchor', 'anchor', 'gap'].map((x) => x),
  );
});

test('compact 两行 order 规则在 s21 切片在位且被引入（组件依赖切片——chatIndicator ⑪ 同族断言）', () => {
  const s21 = readFileSync(join(process.cwd(), 'src/m3x/generated/s21-x1r412.css'), 'utf8');
  expect(s21.includes('#canvas[data-size="compact"] .composer .comp-tools{'), 'compact 两行布局的容器规则在位').toBeTruthy();
  expect(s21.includes('#canvas[data-size="compact"] .comp-tools #btnAttach{order:1}'), 'order 1 = 附件').toBeTruthy();
  expect(s21.includes('#canvas[data-size="compact"] .comp-tools #tokenChip{order:2}'), 'order 2 = Token').toBeTruthy();
  expect(s21.includes('#canvas[data-size="compact"] .comp-tools .anchor:has(#btnSlash){order:3}'), 'order 3 = 斜杠').toBeTruthy();
  expect(s21.includes('#canvas[data-size="compact"] .comp-tools .anchor:has(#permChip),'), 'order 4 = 权限').toBeTruthy();
  expect(s21.includes('#canvas[data-size="compact"] .comp-tools .gap{order:5;flex:1 1 100%;height:0;min-height:0}'), 'order 5 = 换行 gap').toBeTruthy();
  expect(s21.includes('#canvas[data-size="compact"] .comp-tools .anchor:has(#modelChip){order:6;flex:0 1 auto;min-width:0;max-width:58%}'), 'order 6 = 模型').toBeTruthy();
  expect(s21.includes('#canvas[data-size="compact"] .comp-tools .splitbtn{order:7;flex:none;margin-left:auto}'), 'order 7 = 发送').toBeTruthy();
  const index = readFileSync(join(process.cwd(), 'src/m3x/generated/index.css'), 'utf8');
  expect(index.includes('./s21-x1r412.css'), 's21 已被 index.css 引入').toBeTruthy();
});

// ---------------- ② 键盘四条（经真实 useChatComposerState 原样接出） ----------------

vi.mock('@/shared/api', () => {
  const okJson = (data: unknown) => Promise.resolve({ ok: true, json: async () => data });
  return {
    api: {
      user: {
        drafts: () => okJson({ success: true, drafts: [] }),
        saveDraft: () => okJson({ success: true }),
        deleteDraft: () => okJson({ success: true }),
        preferences: () => okJson({ success: true, preferences: {} }),
        savePreferences: () => okJson({ success: true, preferences: {} }),
      },
      commands: { list: () => okJson({ success: true, commands: [] }) },
      providers: { skills: () => okJson({ success: true, skills: [] }) },
      files: { search: () => okJson({ success: true, files: [] }) },
      getFiles: () => okJson({ success: true, data: [] }),
    },
  };
});

const PROJECT: Project = {
  projectId: 'project-1',
  displayName: 'Project One',
  fullPath: '/tmp/project-one',
};
const SESSION: ProjectSession = { id: 'session-send' };

// 权限模式循环词表（判据原文：default→acceptEdits→plan→bypassPermissions→default）
const MODES: PermissionMode[] = ['default', 'acceptEdits', 'plan', 'bypassPermissions'];

/** 真实 hook 驱动的 Composer：接线层（任务 9 产品同款形状）把 hook 的返回原样透传给组件，
    权限模式是 hook 的入参状态——Tab 循环经 handleKeyDown → cyclePermissionMode 落到 #permChipTxt。 */
const HookedComposer = ({ sendMessage }: { sendMessage: (message: unknown) => void }) => {
  const [mode, setMode] = useState<PermissionMode>('default');
  const state = useChatComposerState({
    selectedProject: PROJECT,
    selectedSession: SESSION,
    currentSessionId: SESSION.id,
    provider: 'claude',
    permissionMode: mode,
    cyclePermissionMode: () => setMode((current) => MODES[(MODES.indexOf(current as PermissionMode) + 1) % MODES.length]),
    resolvePermissionModeForProvider: (_provider, requested) => requested as PermissionMode,
    currentProviderModel: 'sonnet-4-5',
    currentProviderEffort: 'medium',
    isLoading: false,
    canAbortSession: false,
    tokenBudget: null,
    sendMessage,
    scrollToBottom: () => {},
    addMessage: () => {},
    setIsUserScrolledUp: () => {},
    setPendingPermissionRequests: () => {},
  });
  return (
    <Composer
      compTop={DEMO_COMP_TOP}
      input={state.input}
      textareaRef={state.textareaRef}
      onInputChange={state.handleInputChange}
      onTextareaKeyDown={state.handleKeyDown}
      onTextareaInput={state.handleTextareaInput}
      permissionMode={mode}
    />
  );
};

// 极小的 useState 转发（避免从 react 导入两套钩子破坏可读性）——已并入文件头 import。

beforeEach(() => {
  resetChatDrafts();
});

test('键盘①：Tab 在 textarea 循环权限模式（default→acceptEdits→plan→bypassPermissions→default）', () => {
  const sendMessage = vi.fn();
  render(<HookedComposer sendMessage={sendMessage} />);
  const ta = document.getElementById('ta')!;
  expect(document.getElementById('permChipTxt')!.textContent).toBe('default');
  const prevented1 = fireEvent.keyDown(ta, { key: 'Tab' });
  expect(prevented1, 'Tab 被 handleKeyDown preventDefault').toBe(false);
  expect(document.getElementById('permChipTxt')!.textContent).toBe('acceptEdits');
  fireEvent.keyDown(ta, { key: 'Tab' });
  expect(document.getElementById('permChipTxt')!.textContent).toBe('plan');
  fireEvent.keyDown(ta, { key: 'Tab' });
  expect(document.getElementById('permChipTxt')!.textContent).toBe('bypassPermissions');
  fireEvent.keyDown(ta, { key: 'Tab' });
  expect(document.getElementById('permChipTxt')!.textContent, '一圈回环').toBe('default');
  expect(sendMessage.mock.calls.length, 'Tab 不发送').toBe(0);
});

test('键盘②：Ctrl/Cmd+Enter 发送（handleKeyDown 原样接出，sendMessage 收 chat.send）', async () => {
  const sendMessage = vi.fn();
  render(<HookedComposer sendMessage={sendMessage} />);
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  fireEvent.change(ta, { target: { value: 'hello composer' } });
  await act(async () => {
    fireEvent.keyDown(ta, { key: 'Enter', ctrlKey: true });
  });
  await waitFor(() => {
    expect(sendMessage.mock.calls.some(([m]) => (m as { type?: string }).type === 'chat.send'), 'Ctrl+Enter 发送').toBeTruthy();
  });
  // Cmd+Enter（macOS）同语义
  fireEvent.change(ta, { target: { value: 'second' } });
  await act(async () => {
    fireEvent.keyDown(ta, { key: 'Enter', metaKey: true });
  });
  await waitFor(() => {
    expect(sendMessage.mock.calls.length, 'Cmd+Enter 再发一次').toBe(2);
  });
});

test('键盘③：Shift+Enter 换行不发送（handleKeyDown 两分支都不命中、不摘缺省换行）', () => {
  const sendMessage = vi.fn();
  render(<HookedComposer sendMessage={sendMessage} />);
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  fireEvent.change(ta, { target: { value: 'line one' } });
  const prevented = fireEvent.keyDown(ta, { key: 'Enter', shiftKey: true });
  expect(prevented, 'Shift+Enter 不 preventDefault（换行是浏览器缺省动作，钩子不拦截）').toBe(true);
  expect(sendMessage.mock.calls.length, 'Shift+Enter 不发送').toBe(0);
});

test('键盘④：输入法合成中 Enter 守卫（isComposing 与 Safari 竞态窗两路都不发送）', async () => {
  const sendMessage = vi.fn();
  render(<HookedComposer sendMessage={sendMessage} />);
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  fireEvent.change(ta, { target: { value: 'ime text' } });
  fireEvent.keyDown(ta, { key: 'Enter', isComposing: true });
  expect(sendMessage.mock.calls.length, '合成中的 Enter 不发送').toBe(0);
  // Safari 竞态窗：compositionend 之后立即的 Enter（SAFARI_IME_RACE_WINDOW_MS 内）同样守卫。
  // 钩子把 composition 追踪挂在 window 的 capture 相位（useChatComposerState.ts:324–347）——
  // 同在 window 上派发（compositionend 本身不冒泡，fireEvent 派发到元素够不到 window）。
  fireEvent.compositionEnd(window);
  fireEvent.keyDown(ta, { key: 'Enter' });
  expect(sendMessage.mock.calls.length, 'compositionend 后紧接的 Enter 不发送').toBe(0);
});

// ---------------- ③ chips 菜单：.menu.open 约定 + 回调派发 ----------------

const noop = () => {};

test('静息态：无 .menu.open，六个入口 aria-expanded=false', () => {
  render(<Composer compTop={DEMO_COMP_TOP} />);
  expect(document.querySelectorAll('#composer .menu.open').length).toBe(0);
  for (const id of ['sbArrow', 'btnSlash', 'modelChip', 'permChip']) {
    expect(document.getElementById(id)!.getAttribute('aria-expanded'), `${id} 静息 false`).toBe('false');
  }
});

test('点 #btnSlash 开 #slashMenu（aria-expanded 同步），Esc ① 摘 .open 可关且不复活', () => {
  const { unmount } = render(<Composer compTop={DEMO_COMP_TOP} />);
  fireEvent.click(document.getElementById('btnSlash')!);
  expect(document.getElementById('slashMenu')!.classList.contains('open'), 'menu.open 约定').toBeTruthy();
  expect(document.getElementById('btnSlash')!.getAttribute('aria-expanded')).toBe('true');
  // Esc ①（shell/keyboard）：class-即-状态的层维持 DOM 检测——摘类即关，无 React 状态可失配复活
  const dispose = installKeyboard({
    onPalette: noop, onTermNew: noop, onTermSearch: noop, onTermSearchClose: noop,
    toCanvas: noop, backToL1: noop, onDialogClose: noop, onPaletteClose: noop, onScrLoginEsc: noop,
  });
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(document.getElementById('slashMenu')!.classList.contains('open'), 'Esc ① 关菜单').toBe(false);
  // SSOT 的 Esc ① 只摘类不碰 aria（aria 由下一次 chip 点击/outside closer 归位）——逐句语义
  expect(document.getElementById('btnSlash')!.getAttribute('aria-expanded')).toBe('true');
  dispose();
  unmount();
});

test('锚点排它：点 #permChip 开 permMenu 并关掉开着的 slashMenu（SSOT anchor 通用绑定）', () => {
  render(<Composer compTop={DEMO_COMP_TOP} />);
  fireEvent.click(document.getElementById('btnSlash')!);
  expect(document.getElementById('slashMenu')!.classList.contains('open')).toBeTruthy();
  fireEvent.click(document.getElementById('permChip')!);
  expect(document.getElementById('permMenu')!.classList.contains('open')).toBeTruthy();
  expect(document.getElementById('slashMenu')!.classList.contains('open'), '排它关掉别的菜单').toBe(false);
  expect(document.getElementById('btnSlash')!.getAttribute('aria-expanded')).toBe('false');
  expect(document.getElementById('permChip')!.getAttribute('aria-expanded')).toBe('true');
});

test('点 .anchor 外（如 comp-top）关闭全部打开的菜单（SSOT document closer）', () => {
  render(<Composer compTop={DEMO_COMP_TOP} />);
  fireEvent.click(document.getElementById('sbArrow')!);
  expect(document.getElementById('schedMenu')!.classList.contains('open')).toBeTruthy();
  fireEvent.click(document.getElementById('compTop')!);
  expect(document.getElementById('schedMenu')!.classList.contains('open')).toBe(false);
  expect(document.getElementById('sbArrow')!.getAttribute('aria-expanded')).toBe('false');
});

test('sendBtn 点击派发 onSend 恰一次（排队/演示回合语义归接线层——SSOT L2526 的两分支）', () => {
  const onSend = vi.fn();
  render(<Composer compTop={DEMO_COMP_TOP} onSend={onSend} />);
  fireEvent.click(document.getElementById('sendBtn')!);
  expect(onSend.mock.calls.length).toBe(1);
});

test('schedMenu mi 点击派发 onPickSchedule(data-sched) 并关菜单（SSOT L2554）', () => {
  const onPickSchedule = vi.fn();
  render(<Composer compTop={DEMO_COMP_TOP} onPickSchedule={onPickSchedule} />);
  fireEvent.click(document.getElementById('sbArrow')!);
  const mi = document.querySelector('#schedMenu .mi[data-sched="30 秒后发送"]')!;
  fireEvent.click(mi);
  expect(onPickSchedule.mock.calls).toStrictEqual([['30 秒后发送']]);
  expect(document.getElementById('schedMenu')!.classList.contains('open'), '选完即关').toBe(false);
});

test('slashMenu mi 点击派发 onPickCommand（/cost 项带 data-cost 语义），选完关菜单（SSOT L2555–2558）', () => {
  const onPickCommand = vi.fn();
  render(<Composer compTop={DEMO_COMP_TOP} onPickCommand={onPickCommand} />);
  fireEvent.click(document.getElementById('btnSlash')!);
  const items = [...document.querySelectorAll('#slashMenu .mi')];
  expect(items.length, 'nbadge=12 的 12 项').toBe(12);
  fireEvent.click(items[2]); // /cost
  expect(onPickCommand.mock.calls).toStrictEqual([[{ label: '/cost', sub: '本会话用量与费用', cost: true }]]);
  expect(document.getElementById('slashMenu')!.classList.contains('open'), '选完即关').toBe(false);
});

test('tokenChip 点击派发 onShowCost（SSOT L2553 openDlg(#dlgCost) 的回调语义键；dlg 本体任务 8）', () => {
  const onShowCost = vi.fn();
  render(<Composer compTop={DEMO_COMP_TOP} onShowCost={onShowCost} />);
  fireEvent.click(document.getElementById('tokenChip')!);
  expect(onShowCost.mock.calls.length).toBe(1);
});

test('btnAttach 点击派发 onAttachPicker（SSOT L2552 置 attRow display:flex 的接线语义键；attRow 组件在 comp-top）', () => {
  const onAttachPicker = vi.fn();
  render(<Composer compTop={DEMO_COMP_TOP} onAttachPicker={onAttachPicker} />);
  fireEvent.click(document.getElementById('btnAttach')!);
  expect(onAttachPicker.mock.calls.length).toBe(1);
});

test('permMenu mi 点击：sel 换位 + permChipTxt 换值 + 关菜单 + onSelectMode 回调（SSOT L2570–2575）', () => {
  const onSelectMode = vi.fn();
  render(<Composer compTop={DEMO_COMP_TOP} onSelectMode={onSelectMode} />);
  fireEvent.click(document.getElementById('permChip')!);
  const plan = document.querySelector('#permMenu .mi[data-mode="plan"]')!;
  fireEvent.click(plan);
  expect(plan.classList.contains('sel'), '.sel 移到被点项').toBeTruthy();
  expect(document.querySelector('#permMenu .mi[data-mode="default"]')!.classList.contains('sel'), '排它').toBe(false);
  expect(document.getElementById('permChipTxt')!.textContent).toBe('plan');
  expect(onSelectMode.mock.calls).toStrictEqual([['plan']]);
  expect(document.getElementById('permMenu')!.classList.contains('open'), '选完即关').toBe(false);
});

test('modelChip 开合走同一 anchor 约定；菜单项回调 onSelectModel / onSelectEffort 派发', () => {
  const onSelectModel = vi.fn();
  const onSelectEffort = vi.fn();
  render(<Composer compTop={DEMO_COMP_TOP} onSelectModel={onSelectModel} onSelectEffort={onSelectEffort} />);
  fireEvent.click(document.getElementById('modelChip')!);
  expect(document.getElementById('modelMenu')!.classList.contains('open')).toBeTruthy();
  fireEvent.click(document.querySelector('#modelMenu .mi[data-model="opus-4-1"]')!);
  expect(onSelectModel.mock.calls).toStrictEqual([['opus-4-1']]);
  fireEvent.click(document.querySelector('#modelMenu .mi[data-effort="high"]')!);
  expect(onSelectEffort.mock.calls).toStrictEqual([['high']]);
});
