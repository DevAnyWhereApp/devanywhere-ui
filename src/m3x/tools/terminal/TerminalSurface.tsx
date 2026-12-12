// src/m3x/tools/terminal/TerminalSurface.tsx —— Terminal v2 表面（X1-412 第 6 期任务 1）。
// DOM = SSOT design-X1-refine-412.html tmRender（L2592-2653）的 React 化：标签条（role=tablist、
// .tmtab 三态点 + .tx 关闭钮）、.tmadd、.tmpicker（只影响新标签）、.tmbody、空态 .tm-empty、
// 重开环 .reopen-bar/.reopen-ring（startRing L2630-2643 语义：8s rAF、offset=C*(1-left)、
// 到期永久关闭）与搜索条 .tm-search。ID/class 名逐字符对照（DOM 契约 §4.2），组件零样式规则
// （样式全部来自生成的切片 s07-terminal.css）。
//
// 两种模式（演示模式 props 家族，各表面同名约定；不传 demo = 产品模式）：
// - 演示模式：渲染 SSOT 字面量（tmLine 演示行），不发网络请求、不启 xterm/WS/rAF；
//   重开环定格（offset/secs 由 props 给出，App 侧与 parity interact 同值为 no-op）。
// - 产品模式：复用既有模块 hooks——每标签一个 useShellRuntime 实例挂 xterm（TerminalTabBody，
//   迁移自 TerminalTabContent 的行为锚点），useTerminalSearch 只在活动标签监听（isActive=pane on）；
//   标签状态机（tabs/active/recentlyClosed/reopenTab/expireTab + shells 探测）从 TerminalPanel 移植。
//   与旧面板的差异（登记在任务报告）：无「探测完成后自动建首个标签」——SSOT 把零标签画成
//   .tm-empty 空态，新壳里终端由用户显式打开；关闭最后一个标签时重开条仍保留（SSOT 原型的
//   tm-empty 分支没有画条，属原型缺口，登记任务报告）。
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { SearchAddon } from '@xterm/addon-search';
import type { SearchAddon as SearchAddonType } from '@xterm/addon-search';
import type { Terminal } from '@xterm/xterm';

import { useShellRuntime } from '@/modules/shell/hooks/useShellRuntime';
import { useTerminalSearch } from '@/modules/terminal/hooks/useTerminalSearch';
import { sendSocketMessage } from '@/modules/shell/utils/socket';
import { api, readApiJson } from '@/shared/api';
import { ThemeProvider } from '@/shared/context/ThemeContext';
import type { Project, TerminalConnectionStatus, TerminalTabMeta } from '@/shared/types';
import { attachTerminalCommands, takePendingTerminalNewTabs } from '@/m3x/tools/terminal/terminalCommands';
import { showSnackbar } from '@/m3x/overlays/feedback';

export type DemoTab = {
  id: number;
  name: string;
  st: 'connected' | 'connecting' | 'disconnected';
};

/** 演示模式 props（各表面同名约定）：不传 = 产品模式。 */
export type DemoTerminal = {
  tabs?: DemoTab[];
  searchOpen?: boolean;
  reopen?: { name: string; offset: number; secs: number } | null;
  empty?: boolean;
};

/** SSOT TM 初始态（L2591）：zsh connected 活动标签 + bash connecting（seq=3、picker='zsh'
 *  随 tabs 派生：seq = 最大标签 id + 1）。 */
const DEMO_DEFAULT_TABS: DemoTab[] = [
  { id: 1, name: 'zsh', st: 'connected' },
  { id: 2, name: 'bash', st: 'connecting' },
];

/** startRing（L2630-2643）：C=69.1（r=11 的周长）、DUR=8000、文案秒数 ceil(left*8)。 */
const RING_CIRCUMFERENCE = 69.1;
const REOPEN_WINDOW_MS = 8000;

/** 旧面板的 shells 探测条目（picker 的来源）。 */
type DiscoveredShell = {
  path: string;
  name: string;
};

/** 重开窗口里的标签：PTY 保持挂载，到期由 TerminalTabBody 的 8s 定时器真正终止。
 *  name 在关闭时刻随 shells 探测解析（事件期计算，重开环文案直接读，不在渲染期取）。 */
type RecentlyClosedTab = TerminalTabMeta & { closedAt: number; name: string };

export type TerminalSurfaceProps = {
  /** 产品模式的 PTY 宿主项目（旧数据层 Project）；null 时 runtime 挂不上（测试/迁移期口径）。 */
  project?: Project | null;
  /** #pane-term 是否带 .on（useTerminalSearch 的 isActive：只在活动面板监听 Ctrl+Shift+F）。 */
  active?: boolean;
  demo?: DemoTerminal;
};

export function TerminalSurface(props: TerminalSurfaceProps): JSX.Element {
  if (props.demo !== undefined) {
    return <TerminalDemoSurface demo={props.demo} />;
  }
  // 产品路径的标签体（TerminalTabBody → useShellRuntime）消费旧壳 ThemeContext 的 isDarkMode（PTY 的
  // colorScheme 与 xterm 兜底配色）。新壳不挂旧 ThemeProvider——缺了它，首个终端标签一渲染就抛
  // 「useTheme must be used within a ThemeProvider」，React 把整棵树卸载（白屏）。与 SettingsDialog
  // 同款处置：产品路径包一层被动挂载的 ThemeProvider（只读既有偏好，不调 setThemeMode /
  // toggleDarkMode；它会按偏好给 <html> 加/摘 .dark 类、改两个 meta，可见面为零——理由见 App.tsx
  // 的供给说明）。
  return (
    <ThemeProvider>
      <TerminalProductSurface project={props.project ?? null} active={props.active ?? false} />
    </ThemeProvider>
  );
}

// ---------------- 共享标记（属性顺序即 React 序列化顺序，与 parity 手抄期望串一致） ----------------

function TmLine({ name }: { name: string }) {
  return (
    <>
      <div className="tl"><span className="prompt">❯</span>{` echo ${name}`}</div>
      <div className="tl dim">{`${name} · PTY 已连接 · xterm WebGL 渲染`}</div>
      <div className="tl">{' '}</div>
      <div className="tl"><span className="prompt">❯</span>{' '}<span className="tcursor" /></div>
    </>
  );
}

// ---------------- 演示模式：SSOT 字面量 + TM 状态机的轻量移植（不发请求、不启 rAF） ----------------

function TerminalDemoSurface({ demo }: { demo: DemoTerminal }): JSX.Element {
  // TM 状态机（L2591）的演示态：tabs/active/seq/picker/search 开合与计数；reopen 由 props 定格。
  // empty 是初始声明（TM.tabs 清空后的那一帧），不是钉死的分支——空态里点「新建标签」回到标签态。
  const [tabs, setTabs] = useState<DemoTab[]>(() => (demo.empty ? [] : (demo.tabs ?? DEMO_DEFAULT_TABS)));
  const [activeId, setActiveId] = useState(1);
  const [seq, setSeq] = useState(() => (demo.empty ? 1 : (demo.tabs ?? DEMO_DEFAULT_TABS).reduce((max, tab) => Math.max(max, tab.id), 0) + 1));
  const [picker, setPicker] = useState('zsh');
  const [searchOpen, setSearchOpen] = useState(demo.searchOpen ?? false);
  const [searchCount, setSearchCount] = useState({ cur: 0, total: 0 });
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pickerSelectRef = useRef<HTMLSelectElement | null>(null);

  // SSOT tmRender L2620：pk.value = TM.picker（DOM 属性写，不走受控 value——静态标记不产生 selected）。
  useEffect(() => {
    if (pickerSelectRef.current) pickerSelectRef.current.value = picker;
  }, [picker]);

  const shownTabs = demo.reopen ? tabs.filter((tab) => tab.name !== demo.reopen!.name) : tabs;
  const shownActiveId = demo.reopen ? (shownTabs[0]?.id ?? 0) : activeId;
  const activeTab = shownTabs.find((tab) => tab.id === shownActiveId) ?? shownTabs[0];

  // newTmTab（L2623）：新标签用 picker 值命名、立即激活。
  const newTab = () => {
    setTabs((prev) => [...prev, { id: seq, name: picker || 'zsh', st: 'connected' }]);
    setActiveId(seq);
    setSeq(seq + 1);
  };

  // tmClose（L2624-2629）：摘除、活动落到首个存活标签。.tx 的 stopPropagation 保证不触发标签点击。
  const closeTab = (id: number) => {
    setTabs((prev) => {
      const next = prev.filter((tab) => tab.id !== id);
      setActiveId((current) => (current === id ? (next[0]?.id ?? 0) : current));
      return next;
    });
  };

  // tmSearchCount（L2646-2650）：q ? min(9, 出现次数) : 0；cur = total ? 1 : 0。
  const recount = () => {
    const q = searchInputRef.current?.value ?? '';
    const bodyText = document.getElementById('tmBody')?.textContent ?? '';
    const total = q ? Math.min(9, bodyText.split(q).length - 1) : 0;
    setSearchCount({ cur: total ? 1 : 0, total });
  };
  // tmStep（L2652）。
  const step = (d: number) => {
    setSearchCount((prev) => {
      if (!prev.total) return prev;
      return { ...prev, cur: ((prev.cur - 1 + d + prev.total) % prev.total) + 1 };
    });
  };

  if (shownTabs.length === 0) {
    // 空态（SSOT L2598）：与 tmRender 的 tm-empty 分支逐字符对应（style="flex:1" 内联保留）。
    return (
      <div className="termwrap" id="tmRoot">
        <div className="tm-empty" style={{ flex: 1 }}>
          <span className="big"><svg className="ic"><use href="#i-sqterm" /></svg></span>
          <span className="t-title-l">No terminal open</span>
          <span className="t-body-s">没有打开的终端</span>
          <button className="btn btn-tonal sm" id="tmEmptyNew" onClick={newTab}><svg className="ic s16"><use href="#i-add" /></svg>新建标签</button>
        </div>
      </div>
    );
  }

  return (
    <div className="termwrap" id="tmRoot">
      <div className="tmtabs" role="tablist" aria-label="终端子标签">
        {shownTabs.map((tab) => (
          <button
            key={tab.id}
            className={`tmtab ${tab.st}${tab.id === shownActiveId ? ' on' : ''}`}
            role="tab"
            aria-selected={tab.id === shownActiveId}
            data-tid={tab.id}
            onClick={() => setActiveId(tab.id)}
          >
            <span className="tdot" /><span>{tab.name}</span>
            <span
              className="tx"
              data-close={tab.id}
              role="button"
              aria-label="关闭标签"
              onClick={(event) => {
                event.stopPropagation();
                closeTab(tab.id);
              }}
            ><svg className="ic s14"><use href="#i-close" /></svg></span>
          </button>
        ))}
        <button className="tmadd" id="tmAdd" title="新建终端标签（Ctrl+Shift+`）" aria-label="新建终端标签" onClick={newTab}><svg className="ic s18"><use href="#i-add" /></svg></button>
        <span className="tmpicker">{'新标签 Shell '}<select
          className="m3-select"
          id="tmPicker"
          aria-label="新标签 Shell"
          ref={pickerSelectRef}
          onChange={(event) => {
            // L2617：变更只写 TM.picker 并提示——不影响运行中的标签，只影响之后新建的。
            setPicker(event.target.value);
            console.info('Shell picker 仅影响以后新建的 tab，不影响运行中的标签');
          }}
        ><option>zsh</option><option>bash</option><option>fish</option></select></span>
      </div>
      <div className="tmbody" id="tmBody">
        {activeTab ? <TmLine name={activeTab.name} /> : null}
        <div className={demo.reopen ? 'reopen-bar show' : 'reopen-bar'} id="reopenBar">
          <svg className="reopen-ring" viewBox="0 0 26 26"><circle className="rg-bg" cx="13" cy="13" r="11" /><circle
            className="rg-fg"
            id="rgFg"
            cx="13"
            cy="13"
            r="11"
            style={demo.reopen ? { strokeDashoffset: String(demo.reopen.offset) } : undefined}
          /></svg>
          <span id="reopenTxt">{demo.reopen ? `重新打开 ${demo.reopen.name}（${demo.reopen.secs}s）` : '重新打开'}</span>
        </div>
        <div className={searchOpen ? 'tm-search show' : 'tm-search'} id="tmSearch">
          <svg className="ic s16" style={{ color: 'var(--on-surface-var)' }}><use href="#i-search" /></svg>
          <input
            id="tmSearchInput"
            placeholder="在终端中查找…"
            aria-label="查找"
            ref={searchInputRef}
            onChange={recount}
          />
          <span className="tm-count" id="tmCount">{`${searchCount.cur}/${searchCount.total}`}</span>
          <button className="icon-btn small" id="tmPrev" aria-label="上一个" onClick={() => step(-1)}><svg className="ic s16"><use href="#i-up" /></svg></button>
          <button className="icon-btn small" id="tmNext" aria-label="下一个" onClick={() => step(1)}><svg className="ic s16"><use href="#i-down" /></svg></button>
          <button className="icon-btn small" id="tmSearchClose" aria-label="关闭查找" onClick={() => setSearchOpen(false)}><svg className="ic s16"><use href="#i-close" /></svg></button>
        </div>
      </div>
    </div>
  );
}

// ---------------- 产品模式：TerminalPanel 标签状态机 + 每标签 useShellRuntime ----------------

type TerminalProductSurfaceProps = {
  project: Project | null;
  active: boolean;
};

function TerminalProductSurface({ project, active }: TerminalProductSurfaceProps): JSX.Element {
  // shells 探测（旧 TerminalPanel 同款）：null = 探测中，picker 用 SSOT 三项兜底。
  const [shells, setShells] = useState<DiscoveredShell[] | null>(null);
  const [defaultShellPath, setDefaultShellPath] = useState<string | null>(null);

  // 标签状态机（TerminalPanel.tsx:44-137 语义移植）。
  const [tabs, setTabs] = useState<TerminalTabMeta[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [recentlyClosed, setRecentlyClosed] = useState<RecentlyClosedTab[]>([]);
  const [statusByTab, setStatusByTab] = useState<Record<string, TerminalConnectionStatus>>({});
  const tabSeqRef = useRef(0);

  // 活动标签的 runtime 引用（搜索条挂在表面上，指向活动标签的 xterm/SearchAddon）。
  const activeTerminalRef = useRef<Terminal | null>(null);
  const activeAddonRef = useRef<SearchAddonType | null>(null);
  const search = useTerminalSearch({
    searchAddonRef: activeAddonRef,
    terminalRef: activeTerminalRef,
    isActive: active,
  });
  const {
    searchOpen,
    query,
    setQuery,
    resultIndex,
    resultCount,
    searchInputRef,
    closeSearch,
    goToNextMatch,
    goToPreviousMatch,
    handleInputKeyDown,
  } = search;

  useEffect(() => {
    let cancelled = false;
    api.shells
      .list()
      .then(async (response) => {
        const body = await readApiJson<{ shells?: DiscoveredShell[] }>(response);
        if (cancelled) return;
        const discovered = Array.isArray(body.shells) ? body.shells : [];
        setShells(discovered);
        setDefaultShellPath((current) => current ?? discovered[0]?.path ?? null);
      })
      .catch(() => {
        if (cancelled) return;
        setShells([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const shellNameOf = useCallback(
    (tab: TerminalTabMeta): string =>
      shells?.find((shell) => shell.path === tab.shellId)?.name ?? 'shell',
    [shells],
  );

  const createTab = useCallback(() => {
    tabSeqRef.current += 1;
    const id = `t${tabSeqRef.current}`;
    setTabs((prev) => [...prev, { id, shellId: defaultShellPath }]);
    setActiveTabId(id);
  }, [defaultShellPath]);

  const closeTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const index = prev.findIndex((tab) => tab.id === tabId);
        if (index < 0) return prev;
        const neighbor = prev[index + 1] ?? prev[index - 1] ?? null;
        setRecentlyClosed((current) => [...current, { ...prev[index], closedAt: Date.now(), name: shellNameOf(prev[index]) }]);
        setActiveTabId((current) => (current === tabId ? neighbor?.id ?? null : current));
        return prev.filter((tab) => tab.id !== tabId);
      });
    },
    [shellNameOf],
  );

  const reopenTab = useCallback(
    (tabId: string) => {
      setRecentlyClosed((prev) => {
        const entry = prev.find((candidate) => candidate.id === tabId);
        if (!entry) return prev;
        const meta: TerminalTabMeta = { id: entry.id, shellId: entry.shellId };
        setTabs((current) => [...current, meta]);
        setActiveTabId(tabId);
        return prev.filter((candidate) => candidate.id !== tabId);
      });
    },
    [],
  );

  const expireTab = useCallback((tabId: string) => {
    setRecentlyClosed((prev) => prev.filter((candidate) => candidate.id !== tabId));
    setStatusByTab((prev) => {
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
  }, []);

  const handleStatusChange = useCallback((tabId: string, status: TerminalConnectionStatus) => {
    setStatusByTab((prev) => (prev[tabId] === status ? prev : { ...prev, [tabId]: status }));
  }, []);

  // 命令总线（terminalCommands）：App 的键盘/FAB 回调 → 本表面的真实行为。挂载即注册并消费
  // 排队的 newTab（快捷键在 pane 打开前按下的时序），卸载注销。回调身份经 ref 同步到最新。
  const createTabRef = useRef(createTab);
  const searchCommandsRef = useRef<{ openSearch(): void; closeSearch(): void }>({
    openSearch: () => {},
    closeSearch: () => {},
  });
  useEffect(() => {
    createTabRef.current = createTab;
  });
  useEffect(() => {
    searchCommandsRef.current = { openSearch: search.openSearch, closeSearch: search.closeSearch };
  });
  useEffect(() => {
    attachTerminalCommands({
      newTab: () => createTabRef.current(),
      openSearch: () => searchCommandsRef.current.openSearch(),
      closeSearch: () => searchCommandsRef.current.closeSearch(),
    });
    const pending = takePendingTerminalNewTabs();
    for (let i = 0; i < pending; i += 1) createTabRef.current();
    return () => attachTerminalCommands(null);
  }, []);

  // 重开环视觉（startRing L2630-2643）：rAF 循环在 effect 里起，t0 从 effect 闭包取（Review Focus 2）；
  // 只写 DOM（文本与 offset），到期收口由 TerminalTabBody 的 8s 定时器经 expireTab 完成（React 状态）。
  const reopenFgRef = useRef<SVGCircleElement | null>(null);
  const reopenTxtRef = useRef<HTMLSpanElement | null>(null);
  const newestClosed = recentlyClosed.length > 0 ? recentlyClosed[recentlyClosed.length - 1] : null;
  const newestClosedId = newestClosed?.id ?? null;
  const newestClosedAt = newestClosed?.closedAt ?? 0;
  const newestClosedName = newestClosed?.name ?? '';
  useEffect(() => {
    if (!newestClosedId) return;
    const t0 = performance.now();
    let raf = 0;
    const frame = (ts: number) => {
      const left = 1 - (ts - t0) / REOPEN_WINDOW_MS;
      if (left <= 0) return; // 到期后停帧；重开条随 recentlyClosed 清理收起（SSOT bar.classList.remove('show')）
      if (reopenFgRef.current) reopenFgRef.current.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - left));
      if (reopenTxtRef.current) {
        reopenTxtRef.current.textContent = `重新打开 ${newestClosedName}（${Math.ceil(left * 8)}s）`;
      }
      raf = window.requestAnimationFrame(frame);
    };
    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, [newestClosedId, newestClosedAt, newestClosedName]);

  const pickerValue = defaultShellPath ?? (shells === null ? '' : shells[0]?.path ?? '');
  const pickerOptions: ReadonlyArray<{ value: string; label: string }> = shells && shells.length > 0
    ? shells.map((shell) => ({ value: shell.path, label: shell.name }))
    : [
        { value: 'zsh', label: 'zsh' },
        { value: 'bash', label: 'bash' },
        { value: 'fish', label: 'fish' },
      ];

  const onPickerChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setDefaultShellPath(event.target.value);
    console.info('Shell picker 仅影响以后新建的 tab，不影响运行中的标签');
  };

  const bodyTabs: ReadonlyArray<TerminalTabMeta> = [
    ...tabs,
    ...recentlyClosed.filter((entry) => !tabs.some((tab) => tab.id === entry.id)),
  ];

  const empty = tabs.length === 0 && recentlyClosed.length === 0;
  const closedSlot = newestClosed;

  return (
    <div className="termwrap" id="tmRoot">
      {empty ? (
        <div className="tm-empty" style={{ flex: 1 }}>
          <span className="big"><svg className="ic"><use href="#i-sqterm" /></svg></span>
          <span className="t-title-l">No terminal open</span>
          <span className="t-body-s">没有打开的终端</span>
          <button className="btn btn-tonal sm" id="tmEmptyNew" onClick={() => createTabRef.current()}><svg className="ic s16"><use href="#i-add" /></svg>新建标签</button>
        </div>
      ) : (
        <>
          <div className="tmtabs" role="tablist" aria-label="终端子标签">
            {tabs.map((tab) => {
              const st = statusByTab[tab.id] ?? 'connecting';
              return (
                <button
                  key={tab.id}
                  className={`tmtab ${st}${tab.id === activeTabId ? ' on' : ''}`}
                  role="tab"
                  aria-selected={tab.id === activeTabId}
                  data-tid={tab.id}
                  onClick={() => setActiveTabId(tab.id)}
                >
                  <span className="tdot" /><span>{shellNameOf(tab)}</span>
                  <span
                    className="tx"
                    data-close={tab.id}
                    role="button"
                    aria-label="关闭标签"
                    onClick={(event) => {
                      event.stopPropagation();
                      closeTab(tab.id);
                    }}
                  ><svg className="ic s14"><use href="#i-close" /></svg></span>
                </button>
              );
            })}
            <button className="tmadd" id="tmAdd" title="新建终端标签（Ctrl+Shift+`）" aria-label="新建终端标签" onClick={() => createTabRef.current()}><svg className="ic s18"><use href="#i-add" /></svg></button>
            <span className="tmpicker">{'新标签 Shell '}<select
              className="m3-select"
              id="tmPicker"
              aria-label="新标签 Shell"
              value={pickerValue}
              onChange={onPickerChange}
            >{pickerOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}</select></span>
          </div>
          <div className="tmbody" id="tmBody">
            {bodyTabs.map((tab) => (
              <TerminalTabBody
                key={tab.id}
                tab={tab}
                project={project}
                shellName={shellNameOf(tab)}
                isActive={tab.id === activeTabId}
                isPendingClose={recentlyClosed.some((entry) => entry.id === tab.id)}
                activeTerminalRef={activeTerminalRef}
                activeAddonRef={activeAddonRef}
                onStatusChange={handleStatusChange}
                onExpired={expireTab}
              />
            ))}
            <div
              className={closedSlot ? 'reopen-bar show' : 'reopen-bar'}
              id="reopenBar"
              onClick={closedSlot ? () => reopenTab(closedSlot.id) : undefined}
            >
              <svg className="reopen-ring" viewBox="0 0 26 26"><circle className="rg-bg" cx="13" cy="13" r="11" /><circle
                className="rg-fg"
                id="rgFg"
                cx="13"
                cy="13"
                r="11"
                ref={reopenFgRef}
              /></svg>
              <span id="reopenTxt" ref={reopenTxtRef}>{closedSlot ? `重新打开 ${closedSlot.name}（8s）` : '重新打开'}</span>
            </div>
            <div className={searchOpen ? 'tm-search show' : 'tm-search'} id="tmSearch">
              <svg className="ic s16" style={{ color: 'var(--on-surface-var)' }}><use href="#i-search" /></svg>
              <input
                id="tmSearchInput"
                placeholder="在终端中查找…"
                aria-label="查找"
                ref={searchInputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleInputKeyDown}
              />
              <span className="tm-count" id="tmCount">{`${Math.max(resultIndex + 1, 0)}/${resultCount}`}</span>
              <button className="icon-btn small" id="tmPrev" aria-label="上一个" onClick={goToPreviousMatch}><svg className="ic s16"><use href="#i-up" /></svg></button>
              <button className="icon-btn small" id="tmNext" aria-label="下一个" onClick={goToNextMatch}><svg className="ic s16"><use href="#i-down" /></svg></button>
              <button className="icon-btn small" id="tmSearchClose" aria-label="关闭查找" onClick={closeSearch}><svg className="ic s16"><use href="#i-close" /></svg></button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------- 每标签的 PTY 宿主（TerminalTabContent 的行为锚点迁移） ----------------

type TerminalTabBodyProps = {
  tab: TerminalTabMeta;
  project: Project | null;
  shellName: string;
  isActive: boolean;
  isPendingClose: boolean;
  activeTerminalRef: { current: Terminal | null };
  activeAddonRef: { current: SearchAddonType | null };
  onStatusChange: (tabId: string, status: TerminalConnectionStatus) => void;
  onExpired: (tabId: string) => void;
};

function TerminalTabBody({
  tab,
  project,
  shellName,
  isActive,
  isPendingClose,
  activeTerminalRef,
  activeAddonRef,
  onStatusChange,
  onExpired,
}: TerminalTabBodyProps): JSX.Element {
  const {
    terminalContainerRef,
    terminalRef,
    wsRef,
    isConnected,
    isInitialized,
    isConnecting,
  } = useShellRuntime({
    selectedProject: project,
    selectedSession: null,
    initialCommand: null,
    isPlainShell: true,
    bypassPermissions: false,
    minimal: false,
    autoConnect: true,
    // 标签的 shell 建档即定死（picker 只喂新标签），没有重启路径。
    isRestarting: false,
    interactiveShell: true,
    shellId: tab.shellId,
    interactiveTag: tab.id,
  });

  // 标签点三态（旧 TerminalTabContent 同款上报）。
  useEffect(() => {
    const status: TerminalConnectionStatus = isConnected
      ? 'connected'
      : isConnecting || !isInitialized
        ? 'connecting'
        : 'disconnected';
    onStatusChange(tab.id, status);
  }, [isConnected, isConnecting, isInitialized, onStatusChange, tab.id]);

  // 重开窗口到期：PTY 真正终止（close 帧）后交给面板清理 recentlyClosed（旧 TerminalTabContent 同款）。
  // 8b-4b② snackbar 面收口：到期的用户可见反馈走统一反馈 showSnackbar（原按 7.5 并轨前的口径
  // 走 console.info——评审跟进 P3-③ 的临时代码，随本批接到产品；console.info 是演示口径的形态）。
  useEffect(() => {
    if (!isPendingClose) return;
    const expiryTimer = window.setTimeout(() => {
      sendSocketMessage(wsRef.current, { type: 'close' });
      showSnackbar('重开窗口已关闭 · PTY 已终止');
      onExpired(tab.id);
    }, REOPEN_WINDOW_MS);
    return () => {
      window.clearTimeout(expiryTimer);
    };
  }, [isPendingClose, onExpired, tab.id, wsRef]);

  // 搜索 addon 加载到本标签的 xterm 上（旧 TerminalTabContent 同款，useShellTerminal 保持不动）。
  const searchAddonRef = useRef<SearchAddonType | null>(null);
  useEffect(() => {
    if (!isInitialized) return;
    const terminal = terminalRef.current;
    if (!terminal) return;
    const addon = new SearchAddon();
    terminal.loadAddon(addon);
    searchAddonRef.current = addon;
    return () => {
      searchAddonRef.current = null;
      addon.dispose();
    };
  }, [isInitialized, terminalRef]);

  // 活动标签的 xterm/addon 引用交给表面级搜索条（每次提交后同步，引用内容随初始化进展变化）。
  useEffect(() => {
    if (!isActive) return;
    activeTerminalRef.current = terminalRef.current;
    activeAddonRef.current = searchAddonRef.current;
  });

  return (
    <div
      data-terminal-tab-body={tab.id}
      aria-label={shellName}
      style={{
        position: 'absolute',
        inset: 0,
        display: isActive ? 'block' : 'none',
      }}
    >
      <div ref={terminalContainerRef} style={{ width: '100%', height: '100%', outline: 'none' }} />
    </div>
  );
}
