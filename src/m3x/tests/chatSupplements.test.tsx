// src/m3x/tests/chatSupplements.test.tsx —— 任务 10 批 10a：C03 模型库（ModelLibrarySup）与
// C04 命令结果弹窗（CommandResultSup）的 jsdom 半边。期望 DOM 从批准草案
// design-X1-412-sup-01-draft-c03-c06.html 的 C03/C04 段逐字手抄（2026-12-04 用户整体批准；
// 已随本批迁入 sup-01，两端同文）：
//   #dlgModelLib（C03，两状态分支同挂、由 #canvas[data-sup] 切片规则放出）；
//   #dlgCmdHelp / #dlgCmdStatus / #dlgCmdModels（C04 三屏）。
// 逻辑消费（子计划任务 10 的 C 表）：数据形状对照锚点 ModelLibraryPanel.tsx
// （PROVIDERS / customModels(recordId+confirmDeleteRecordId) / predefinedModels / CUSTOM_MODELS_ONLY /
//  notice / onDone）与 CommandResultModal.tsx（HelpCommandData.commands / StatusCommandData /
//  ModelCommandData + showSearch>6 / isCustom / isCurrent / onSelectProviderModel）。
// Q 项落定（同批准）：Q1 Provider 补齐 Kimi 共 6 项；Q7 PROVIDER_LABELS 补 6 项；
// Q2 锚点 providerEffortLevels 留白不造 UI（断言草案契约里没有任何 effort UI）。
import { cleanup, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, test } from 'vitest'

import { CommandResultSup, PROVIDER_LABELS } from '@/m3x/chat/supplements/CommandResultSup'
import { ModelLibrarySup } from '@/m3x/chat/supplements/ModelLibrarySup'

// —— 批准草案（= sup-01 迁入段）#dlgModelLib 的 .dlg 子树，原样手抄 ——
// 逐字豁免（申报：lane5-report-batch10a.md）：草案两个 <form> 的 onsubmit="return false" 是草案页
// 防提交的内联属性，React 对 on* 非事件属性一律丢弃（Invalid event handler property，实测大小写
// 变体均拦）——手抄常量与组件同步省略该属性；对账 W1 只比 data-* 属性，设计侧该属性不进任何判据。
// 组件以 onSubmit preventDefault 承接同一语义。
const DRAFT_C03_DLG_HTML = `
<div class="dlg wide" role="dialog" aria-modal="true" aria-label="模型库">
  <div class="set-main">
    <div class="set-head">
      <span class="dlg-ic"><svg class="ic"><use href="#i-layers"/></svg></span>
      <div class="dlg-head-text">
        <h2>模型库</h2>
        <div class="dlg-sub">添加提供者支持的模型 ID；内置模型保持只读锁定。</div>
      </div>
      <button class="btn btn-outlined sm" type="button" id="mlBackBtn"><svg class="ic s16"><use href="#i-back"/></svg>返回模型列表</button>
      <button class="icon-btn" type="button" data-dlg-close="" aria-label="关闭模型库" title="关闭"><svg class="ic s20"><use href="#i-close"/></svg></button>
    </div>

    <div class="set-body">
      <div class="pillbar ml-provs" role="tablist" aria-label="提供者">
        <button class="ppill on" role="tab" aria-selected="true" data-ml-prov="claude"><svg class="ic s16"><use href="#i-claude"/></svg>Claude</button>
        <button class="ppill" role="tab" aria-selected="false" data-ml-prov="codex"><span class="mg">Cx</span>Codex</button>
        <button class="ppill" role="tab" aria-selected="false" data-ml-prov="cursor"><span class="mg">Cu</span>Cursor</button>
        <button class="ppill" role="tab" aria-selected="false" data-ml-prov="opencode"><span class="mg">OC</span>OpenCode</button>
        <button class="ppill" role="tab" aria-selected="false" data-ml-prov="zcode"><svg class="ic s16"><use href="#i-zcode"/></svg>ZCode</button>
        <button class="ppill" role="tab" aria-selected="false" data-ml-prov="kimi"><span class="mg">K</span>Kimi</button>
      </div>

      <div class="ml-grid">
        <form class="sup ml-form ml-mode-add">
          <div class="ml-form-head">
            <div>
              <div class="ml-form-t">添加自定义模型</div>
              <div class="ml-form-d">模型 ID 将按原文发送给 Claude。</div>
            </div>
          </div>
          <label class="ml-field">
            <span class="ml-fl">模型名称</span>
            <input class="tfield" placeholder="例如：GPT-5.5 Pro" maxlength="80" aria-label="模型名称">
          </label>
          <label class="ml-field">
            <span class="ml-fl">模型 ID</span>
            <input class="tfield mono" placeholder="例如：claude-sonnet-4-6" maxlength="200" spellcheck="false" aria-label="模型 ID">
            <span class="ml-help">使用提供者 CLI 接受的准确标识符，不能包含空格。</span>
          </label>
          <button class="btn btn-filled" type="submit" style="width:100%"><svg class="ic"><use href="#i-add"/></svg>添加模型</button>
        </form>

        <form class="sup ml-form ml-mode-edit">
          <div class="ml-form-head">
            <div>
              <div class="ml-form-t">编辑自定义模型</div>
              <div class="ml-form-d">模型 ID 将按原文发送给 Claude。</div>
            </div>
            <button class="icon-btn small" type="button" id="mlCancelEdit" aria-label="取消编辑" title="取消编辑"><svg class="ic s16"><use href="#i-close"/></svg></button>
          </div>
          <label class="ml-field">
            <span class="ml-fl">模型名称</span>
            <input class="tfield" value="Gateway Sonnet" maxlength="80" aria-label="模型名称">
          </label>
          <label class="ml-field">
            <span class="ml-fl">模型 ID</span>
            <input class="tfield mono" value="claude-sonnet-4-6" maxlength="200" spellcheck="false" aria-label="模型 ID">
            <span class="ml-help">使用提供者 CLI 接受的准确标识符，不能包含空格。</span>
          </label>
          <div class="ml-notice" role="status"><svg class="ic"><use href="#i-check-circle"/></svg>Gateway Sonnet 已更新。</div>
          <button class="btn btn-filled" type="submit" style="width:100%"><svg class="ic"><use href="#i-check"/></svg>保存更改</button>
        </form>

        <div class="ml-lists">
          <section>
            <div class="ml-sec-head">
              <div>
                <div class="set-sec">你的模型</div>
                <div class="ml-sec-sub">可编辑，保存在 auth.db</div>
              </div>
              <span class="statuschip off">2</span>
            </div>

            <div class="set-row sup ml-only-off">
              <span class="rt">
                <span class="rn">仅使用我的模型</span>
                <span class="rs">在所有模型选择器中隐藏 Claude 的内置模型，并将您的第一个模型设为默认模型。在您添加模型之前，内置模型仍会显示。</span>
              </span>
              <button class="switch" type="button" role="switch" aria-checked="false" aria-label="仅使用我的模型" data-ml-toggle-only="on"><span class="thumb"></span></button>
            </div>

            <div class="set-row sup ml-only-on">
              <span class="rt">
                <span class="rn">仅使用我的模型</span>
                <span class="rs">已启用：所有模型选择器仅列出下方自定义模型，并以第一个为默认。</span>
              </span>
              <button class="switch on" type="button" role="switch" aria-checked="true" aria-label="仅使用我的模型" data-ml-toggle-only="off"><span class="thumb"></span></button>
            </div>

            <div class="ml-stack" style="display:flex">
              <div class="set-row ml-custom">
                <div class="ml-custom-top">
                  <span class="rt">
                    <span class="ml-custom-name"><span class="rn">Gateway Sonnet</span><span class="statuschip ok">自定义</span></span>
                    <span class="rs mono">claude-sonnet-4-6</span>
                  </span>
                  <span class="ml-custom-acts">
                    <button class="icon-btn small" type="button" aria-label="编辑 Gateway Sonnet" title="编辑"><svg class="ic s16"><use href="#i-edit"/></svg></button>
                    <button class="icon-btn small" type="button" aria-label="删除 Gateway Sonnet" title="删除"><svg class="ic s16"><use href="#i-delete"/></svg></button>
                  </span>
                </div>
              </div>

              <div class="set-row ml-custom sup ml-custom-row-confirm">
                <div class="ml-custom-top">
                  <span class="rt">
                    <span class="ml-custom-name"><span class="rn">Gateway Haiku</span><span class="statuschip ok">自定义</span></span>
                    <span class="rs mono">claude-haiku-4-5-gw</span>
                  </span>
                </div>
                <div class="ml-confirm">
                  <span>从所有模型选择器中删除此模型？</span>
                  <span class="ml-confirm-acts">
                    <button class="btn btn-text sm" type="button">取消</button>
                    <button class="btn btn-err sm" type="button">删除</button>
                  </span>
                </div>
              </div>

              <div class="set-row ml-custom sup ml-custom-row-plain">
                <div class="ml-custom-top">
                  <span class="rt">
                    <span class="ml-custom-name"><span class="rn">Gateway Haiku</span><span class="statuschip ok">自定义</span></span>
                    <span class="rs mono">claude-haiku-4-5-gw</span>
                  </span>
                  <span class="ml-custom-acts">
                    <button class="icon-btn small" type="button" aria-label="编辑 Gateway Haiku" title="编辑"><svg class="ic s16"><use href="#i-edit"/></svg></button>
                    <button class="icon-btn small" type="button" aria-label="删除 Gateway Haiku" title="删除"><svg class="ic s16"><use href="#i-delete"/></svg></button>
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section>
            <div class="ml-sec-head">
              <div>
                <div class="set-sec">内置模型</div>
                <div class="ml-sec-sub">由 DevAnyWhere 维护，只读</div>
              </div>
              <span class="statuschip off sup ml-builtins-list">3</span>
            </div>

            <div class="sup ml-readonly-group ml-builtins-list">
              <div class="set-row">
                <span class="ic-l"><svg class="ic"><use href="#i-lock"/></svg></span>
                <span class="rt"><span class="rn">Claude Sonnet 4.5</span><span class="rs mono">claude-sonnet-4-5</span></span>
              </div>
              <div class="set-row">
                <span class="ic-l"><svg class="ic"><use href="#i-lock"/></svg></span>
                <span class="rt"><span class="rn">Claude Opus 4.1</span><span class="rs mono">claude-opus-4-1</span></span>
              </div>
              <div class="set-row">
                <span class="ic-l"><svg class="ic"><use href="#i-lock"/></svg></span>
                <span class="rt"><span class="rn">Claude Haiku 4.5</span><span class="rs mono">claude-haiku-4-5</span></span>
              </div>
            </div>

            <div class="sup ml-dashed ml-builtins-hidden" role="status">
              <svg class="ic"><use href="#i-info"/></svg>
              <span>开启“仅使用我的模型”时，这些模型不会出现在模型选择器中。</span>
            </div>
          </section>
        </div>
      </div>
    </div>

    <div class="cmd-foot">
      <span class="cmd-foot-tip"><svg class="ic"><use href="#i-info"/></svg><span>按 Esc 关闭弹窗。</span></span>
      <button class="btn btn-filled sm" type="button" data-dlg-close="">关闭</button>
    </div>
  </div>
</div>
`;

// —— 批准草案 #dlgCmdHelp 的 .dlg 子树，原样手抄 ——
const DRAFT_C04_HELP_DLG_HTML = `
<div class="dlg wide" role="dialog" aria-modal="true" aria-label="帮助与快捷键">
  <div class="set-main">
    <div class="set-head">
      <span class="dlg-ic"><svg class="ic"><use href="#i-slash"/></svg></span>
      <div class="dlg-head-text">
        <span class="dlg-eyebrow">命令中心</span>
        <h2>/help · 帮助与快捷键</h2>
        <div class="dlg-sub">无需离开聊天即可搜索内置命令、语法模式和命令用法。</div>
      </div>
      <button class="icon-btn" type="button" data-dlg-close="" aria-label="关闭命令结果弹窗" title="关闭"><svg class="ic s20"><use href="#i-close"/></svg></button>
    </div>

    <div class="set-body">
      <div class="cmd-help-grid">
        <div class="cmd-help-main">
          <div class="sup-search">
            <svg class="ic"><use href="#i-search"/></svg>
            <input class="tfield" id="helpSearch" placeholder="筛选命令…" aria-label="筛选命令">
          </div>

          <div class="cmd-cards" id="helpCards">
            <div class="cmd-card" data-cmd="/models builtin 浏览当前提供者可用的模型"><div class="cmd-card-top"><code class="cmd-name">/models</code><span class="statuschip off">builtin</span></div><p class="cmd-desc">浏览当前提供者可用的模型，或打开模型库管理自定义模型。</p></div>
            <div class="cmd-card" data-cmd="/cost builtin 查看当前会话的 Token 用量"><div class="cmd-card-top"><code class="cmd-name">/cost</code><span class="statuschip off">builtin</span></div><p class="cmd-desc">查看当前会话的 Token 用量与费用明细。</p></div>
            <div class="cmd-card" data-cmd="/status builtin 查看运行时、版本、提供者和环境状态"><div class="cmd-card-top"><code class="cmd-name">/status</code><span class="statuschip off">builtin</span></div><p class="cmd-desc">查看运行时、版本、提供者和环境状态。</p></div>
            <div class="cmd-card" data-cmd="/memory builtin 打开项目的 CLAUDE.md 记忆文件"><div class="cmd-card-top"><code class="cmd-name">/memory</code><span class="statuschip off">builtin</span></div><p class="cmd-desc">打开项目的 CLAUDE.md 记忆文件。</p></div>
            <div class="cmd-card" data-cmd="/config builtin 打开设置和配置"><div class="cmd-card-top"><code class="cmd-name">/config</code><span class="statuschip off">builtin</span></div><p class="cmd-desc">打开设置和配置。</p></div>
            <div class="cmd-card" data-cmd="/help builtin 显示命令文档和语法"><div class="cmd-card-top"><code class="cmd-name">/help</code><span class="statuschip off">builtin</span></div><p class="cmd-desc">显示命令文档和语法。</p></div>
            <div class="cmd-card" data-cmd="/compact builtin 压缩当前会话上下文"><div class="cmd-card-top"><code class="cmd-name">/compact</code><span class="statuschip off">builtin</span></div><p class="cmd-desc">压缩当前会话上下文，释放 Token 窗口。</p></div>
            <div class="cmd-card" data-cmd="/review project 评审当前工作区变更"><div class="cmd-card-top"><code class="cmd-name">/review</code><span class="statuschip ok">project</span></div><p class="cmd-desc">评审当前分支改动并给出风险检查清单。</p></div>
          </div>
          <div class="cmd-empty" id="helpEmpty">没有匹配该筛选条件的命令。</div>
        </div>

        <aside class="cmd-aside" aria-label="命令语法与提示">
          <div class="cmd-tip-card">
            <div class="cmd-tip-t"><svg class="ic"><use href="#i-terminal"/></svg>语法</div>
            <div><code>/command arg1 arg2</code></div>
            <div><code>$ARGUMENTS</code> 传递全部参数。</div>
            <div><code>$1</code>、<code>$2</code> 传递位置参数。</div>
            <div><code>@file</code> 引入文件内容。</div>
          </div>
          <div class="cmd-tip-card prim">
            <div class="cmd-tip-t"><svg class="ic"><use href="#i-sparkles"/></svg>快捷提示</div>
            <p>在输入框键入 <code>/</code> 打开命令面板，然后用方向键和 <span class="kbd">Enter</span> 执行命令。</p>
          </div>
        </aside>
      </div>
    </div>

    <div class="cmd-foot">
      <span class="cmd-foot-tip"><svg class="ic"><use href="#i-info"/></svg><span>按 Esc 关闭弹窗。</span></span>
      <button class="btn btn-filled sm" type="button" data-dlg-close="">关闭</button>
    </div>
  </div>
</div>
`;

// —— 批准草案 #dlgCmdStatus 的 .dlg 子树，原样手抄 ——
const DRAFT_C04_STATUS_DLG_HTML = `
<div class="dlg wide cmd-dlg-auto" role="dialog" aria-modal="true" aria-label="系统状态">
  <div class="set-main">
    <div class="set-head">
      <span class="dlg-ic"><svg class="ic"><use href="#i-history"/></svg></span>
      <div class="dlg-head-text">
        <span class="dlg-eyebrow">运行时健康</span>
        <h2>/status · 系统状态</h2>
        <div class="dlg-sub">版本、提供者、运行时和环境详情，一屏掌握。</div>
      </div>
      <button class="icon-btn" type="button" data-dlg-close="" aria-label="关闭命令结果弹窗" title="关闭"><svg class="ic s20"><use href="#i-close"/></svg></button>
    </div>

    <div class="set-body">
      <div class="cmd-health" role="status">
        <div class="cmd-health-l">
          <span class="cmd-health-dot" aria-hidden="true"></span>
          <div>
            <div class="cmd-health-t">运行时在线</div>
            <div class="cmd-health-s">进程 #48291 响应正常</div>
          </div>
        </div>
        <span class="statuschip ok">正常</span>
      </div>

      <div class="cmd-metrics">
        <div class="set-row"><span class="ic-l"><svg class="ic"><use href="#i-layers"/></svg></span><span class="rt"><span class="rn">包名</span></span><span class="mono">devanywhere</span></div>
        <div class="set-row"><span class="ic-l"><svg class="ic"><use href="#i-check-circle"/></svg></span><span class="rt"><span class="rn">版本</span></span><span class="statuschip ok mono">v3.49.0</span></div>
        <div class="set-row"><span class="ic-l"><svg class="ic"><use href="#i-clock"/></svg></span><span class="rt"><span class="rn">运行时长</span></span><span class="mono">2h 18m</span></div>
        <div class="set-row"><span class="ic-l"><svg class="ic"><use href="#i-network"/></svg></span><span class="rt"><span class="rn">提供者</span></span><span class="statuschip prim">Claude</span></div>
        <div class="set-row"><span class="ic-l"><svg class="ic"><use href="#i-sparkles"/></svg></span><span class="rt"><span class="rn">模型</span></span><span class="mono">claude-sonnet-4-5</span></div>
        <div class="set-row"><span class="ic-l"><svg class="ic"><use href="#i-terminal"/></svg></span><span class="rt"><span class="rn">Node.js</span></span><span class="mono">v22.14.0</span></div>
        <div class="set-row"><span class="ic-l"><svg class="ic"><use href="#i-desktop"/></svg></span><span class="rt"><span class="rn">平台</span></span><span class="mono">darwin (arm64)</span></div>
        <div class="set-row"><span class="ic-l"><svg class="ic"><use href="#i-stats"/></svg></span><span class="rt"><span class="rn">内存</span></span><span class="mono">148 MB RSS</span></div>
      </div>
    </div>

    <div class="cmd-foot">
      <span class="cmd-foot-tip"><svg class="ic"><use href="#i-info"/></svg><span>按 Esc 关闭弹窗。</span></span>
      <button class="btn btn-filled sm" type="button" data-dlg-close="">关闭</button>
    </div>
  </div>
</div>
`;

// —— 批准草案 #dlgCmdModels 的 .dlg 子树，原样手抄 ——
const DRAFT_C04_MODELS_DLG_HTML = `
<div class="dlg wide" role="dialog" aria-modal="true" aria-label="选择模型">
  <div class="set-main">
    <div class="set-head">
      <span class="dlg-ic"><svg class="ic"><use href="#i-sparkles"/></svg></span>
      <div class="dlg-head-text">
        <span class="dlg-eyebrow">模型选择</span>
        <h2>/models · 选择模型</h2>
        <div class="dlg-sub">选择此提供者应使用的模型。</div>
      </div>
      <button class="icon-btn" type="button" data-dlg-close="" aria-label="关闭命令结果弹窗" title="关闭"><svg class="ic s20"><use href="#i-close"/></svg></button>
    </div>

    <div class="set-body cmd-models-body">
      <div class="set-row cmd-active-bar">
        <span class="ic-l"><svg class="ic"><use href="#i-claude"/></svg></span>
        <span class="rt">
          <span class="rs">当前模型 · Claude</span>
          <span class="rn mono" id="cmdActiveModel">claude-sonnet-4-5</span>
        </span>
        <button class="btn btn-outlined sm" type="button" id="cmdManageModelsBtn"><svg class="ic s16"><use href="#i-add"/></svg>管理模型</button>
      </div>

      <div class="sup-search">
        <svg class="ic"><use href="#i-search"/></svg>
        <input class="tfield" id="modelSearch" placeholder="搜索 Claude 模型…" aria-label="搜索 Claude 模型">
      </div>

      <div class="cmd-model-grid" id="cmdModelGrid" role="listbox" aria-label="可选模型列表">
        <button class="cmd-mopt sel" type="button" role="option" aria-selected="true" data-mval="claude-sonnet-4-5" data-mkey="claude sonnet 4.5 claude-sonnet-4-5 默认 编码与推理均衡">
          <span class="cmd-mopt-top"><span class="cmd-mopt-title" title="Claude Sonnet 4.5">Claude Sonnet 4.5</span><span class="cmd-mopt-r"><svg class="ic ck"><use href="#i-check"/></svg></span></span>
          <span class="cmd-mopt-id">claude-sonnet-4-5</span>
          <span class="cmd-mopt-desc">默认 · 编码与推理均衡</span>
          <span class="cmd-mopt-tag">当前选中</span>
        </button>
        <button class="cmd-mopt" type="button" role="option" aria-selected="false" data-mval="claude-opus-4-1" data-mkey="claude opus 4.1 claude-opus-4-1 深度复杂任务 推理最强">
          <span class="cmd-mopt-top"><span class="cmd-mopt-title" title="Claude Opus 4.1">Claude Opus 4.1</span><span class="cmd-mopt-r"></span></span>
          <span class="cmd-mopt-id">claude-opus-4-1</span>
          <span class="cmd-mopt-desc">深度复杂任务 · 推理最强</span>
        </button>
        <button class="cmd-mopt" type="button" role="option" aria-selected="false" data-mval="claude-haiku-4-5" data-mkey="claude haiku 4.5 claude-haiku-4-5 轻量快速 极低延迟">
          <span class="cmd-mopt-top"><span class="cmd-mopt-title" title="Claude Haiku 4.5">Claude Haiku 4.5</span><span class="cmd-mopt-r"></span></span>
          <span class="cmd-mopt-id">claude-haiku-4-5</span>
          <span class="cmd-mopt-desc">轻量快速 · 极低延迟</span>
        </button>
        <button class="cmd-mopt" type="button" role="option" aria-selected="false" data-mval="claude-sonnet-4-6" data-mkey="gateway sonnet claude-sonnet-4-6 自定义">
          <span class="cmd-mopt-top"><span class="cmd-mopt-title" title="Gateway Sonnet">Gateway Sonnet</span><span class="cmd-mopt-r"><span class="statuschip ok">自定义</span></span></span>
          <span class="cmd-mopt-id">claude-sonnet-4-6</span>
          <span class="cmd-mopt-desc">自定义网关模型</span>
        </button>
        <button class="cmd-mopt" type="button" role="option" aria-selected="false" data-mval="claude-haiku-4-5-gw" data-mkey="gateway haiku claude-haiku-4-5-gw 自定义">
          <span class="cmd-mopt-top"><span class="cmd-mopt-title" title="Gateway Haiku">Gateway Haiku</span><span class="cmd-mopt-r"><span class="statuschip ok">自定义</span></span></span>
          <span class="cmd-mopt-id">claude-haiku-4-5-gw</span>
          <span class="cmd-mopt-desc">自定义快速网关模型</span>
        </button>
        <button class="cmd-mopt" type="button" role="option" aria-selected="false" data-mval="claude-sonnet-4-20250514" data-mkey="claude sonnet 4 claude-sonnet-4-20250514 上一代稳定版">
          <span class="cmd-mopt-top"><span class="cmd-mopt-title" title="Claude Sonnet 4">Claude Sonnet 4</span><span class="cmd-mopt-r"></span></span>
          <span class="cmd-mopt-id">claude-sonnet-4-20250514</span>
          <span class="cmd-mopt-desc">上一代稳定版</span>
        </button>
        <button class="cmd-mopt" type="button" role="option" aria-selected="false" data-mval="claude-3-7-sonnet-20250219" data-mkey="claude 3.7 sonnet claude-3-7-sonnet-20250219 兼容旧工作流">
          <span class="cmd-mopt-top"><span class="cmd-mopt-title" title="Claude 3.7 Sonnet">Claude 3.7 Sonnet</span><span class="cmd-mopt-r"></span></span>
          <span class="cmd-mopt-id">claude-3-7-sonnet-20250219</span>
          <span class="cmd-mopt-desc">兼容旧工作流</span>
        </button>
      </div>
      <div class="cmd-empty" id="modelEmpty">没有匹配该搜索条件的模型。</div>

      <p class="cmd-hint" id="cmdModelHint">您的选择将保存在本次会话中，并作为新聊天的默认设置。</p>
    </div>

    <div class="cmd-foot">
      <span class="cmd-foot-tip"><svg class="ic"><use href="#i-info"/></svg><span>按 Esc 关闭弹窗。</span></span>
      <button class="btn btn-filled sm" type="button" data-dlg-close="">关闭</button>
    </div>
  </div>
</div>
`;

// 与 chatMsgActions.test 同族的序列化口径（逐元素展开、属性排序、文本孩子合并去空白）。
const serialize = (el: Element): string => {
  const parts: string[] = [];
  const walk = (node: Element): void => {
    const attrs = [...node.attributes]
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

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

// ---------------- 层壳与静息 DOM 契约（比对根 = 各 .dlg，parity 状态同口径） ----------------

test('ModelLibrarySup 层壳：#dlgModelLib = .dialog-layer.sup（可见性由 #canvas[data-sup] 切片规则决定），scrim 带契约 data-dlg-close', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ModelLibrarySup />);
  const layer = host.firstElementChild!;
  expect(layer.tagName).toBe('DIV');
  expect(layer.id).toBe('dlgModelLib');
  expect(layer.className).toBe('dialog-layer sup');
  expect(layer.querySelector('.dlg-scrim')!.getAttribute('data-dlg-close')).toBe('');
});

test('ModelLibrarySup DOM 与批准草案 #dlgModelLib .dlg 手抄逐树相等（两状态分支同挂、Q1 六胶囊）', () => {
  expect(rendered(<ModelLibrarySup />, '.dlg')).toBe(hand(DRAFT_C03_DLG_HTML));
});

test('CommandResultSup 层壳：三屏 #dlgCmdHelp/#dlgCmdStatus/#dlgCmdModels 各为 .dialog-layer.sup（sup-01 同机制）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<CommandResultSup />);
  expect([...host.querySelectorAll(':scope > div')].map((d) => d.id)).toStrictEqual(
    ['dlgCmdHelp', 'dlgCmdStatus', 'dlgCmdModels'],
  );
  for (const d of [...host.querySelectorAll(':scope > div')]) {
    expect(d.className).toBe('dialog-layer sup');
    expect(d.querySelector('.dlg-scrim')!.getAttribute('data-dlg-close')).toBe('');
  }
});

test('CommandResultSup 三屏 DOM 与批准草案手抄逐树相等（help / status / models）', () => {
  expect(rendered(<CommandResultSup />, '#dlgCmdHelp .dlg')).toBe(hand(DRAFT_C04_HELP_DLG_HTML));
  expect(rendered(<CommandResultSup />, '#dlgCmdStatus .dlg')).toBe(hand(DRAFT_C04_STATUS_DLG_HTML));
  expect(rendered(<CommandResultSup />, '#dlgCmdModels .dlg')).toBe(hand(DRAFT_C04_MODELS_DLG_HTML));
});

// ---------------- Q 项落定 ----------------

test('Q1：Provider 胶囊补齐 Kimi 共 6 项（data-ml-prov 六值；Kimi 用 C02 同款 .mg=K 首字母块）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ModelLibrarySup />);
  const pills = [...host.querySelectorAll('.ml-provs .ppill')];
  expect(pills.map((p) => p.getAttribute('data-ml-prov'))).toStrictEqual(
    ['claude', 'codex', 'cursor', 'opencode', 'zcode', 'kimi'],
  );
  expect(pills[5]!.querySelector('.mg')!.textContent).toBe('K');
  expect(pills[0]!.className).toBe('ppill on');
});

test('Q7：PROVIDER_LABELS 补齐 6 项（claude/cursor/codex/opencode/zcode/kimi）', () => {
  expect({ ...PROVIDER_LABELS }).toStrictEqual({
    claude: 'Claude',
    cursor: 'Cursor',
    codex: 'Codex',
    opencode: 'OpenCode',
    zcode: 'ZCode',
    kimi: 'Kimi',
  });
});

test('Q2：EFFORT_LEVELS 留白——C03/C04 契约 DOM 无任何推理力度 UI（锚点 L94 读而未渲染，批准不凭空造）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ModelLibrarySup />);
  host.innerHTML += renderToStaticMarkup(<CommandResultSup />);
  expect(host.textContent!.includes('推理力度'), '不得出现推理力度文案').not.toBeTruthy();
  expect(host.querySelector('[data-ml-effort]')).toBeNull();
  expect([...host.querySelectorAll('[class*="effort"]')].length).toBe(0);
});

// ---------------- 状态分支（两状态由 #canvas[data-sup] 放出，DOM 两分支同挂） ----------------

test('C03 两状态分支同挂：ml-mode-add/ml-only-off/ml-builtins-list/ml-custom-row-confirm（c03-modellib）与 ml-mode-edit/ml-only-on/ml-builtins-hidden/ml-custom-row-plain（custom-only）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ModelLibrarySup />);
  // c03-modellib 放出的分支
  expect(host.querySelector('.ml-form.ml-mode-add')).toBeTruthy();
  const off = host.querySelector('.ml-only-off .switch')!;
  expect(off.getAttribute('aria-checked')).toBe('false');
  expect(off.getAttribute('data-ml-toggle-only')).toBe('on');
  expect(host.querySelector('.ml-builtins-list.ml-readonly-group')).toBeTruthy();
  expect(host.querySelector('.ml-custom-row-confirm')).toBeTruthy();
  // c03-modellib-custom-only 放出的分支
  expect(host.querySelector('.ml-form.ml-mode-edit')).toBeTruthy();
  const on = host.querySelector('.ml-only-on .switch')!;
  expect(on.getAttribute('aria-checked')).toBe('true');
  expect(on.getAttribute('data-ml-toggle-only')).toBe('off');
  expect(host.querySelector('.ml-builtins-hidden')).toBeTruthy();
  expect(host.querySelector('.ml-custom-row-plain')).toBeTruthy();
});

// ---------------- 数据形状对照（锚点派生语义） ----------------

test('C03 计数徽标 = 数据长度（customModels 2 / predefinedModels 3，锚点 customModels.length/predefinedModels.length）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ModelLibrarySup />);
  const secs = [...host.querySelectorAll('.ml-sec-head')];
  expect(secs[0]!.querySelector('.statuschip')!.textContent).toBe('2');
  expect(secs[1]!.querySelector('.statuschip')!.textContent).toBe('3');
});

test('C04 /status 健康横幅与指标行经 StatusCommandData 派生（pid/rssMb/provider 标签）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<CommandResultSup />);
  expect(host.querySelector('#dlgCmdStatus .cmd-health-s')!.textContent).toBe('进程 #48291 响应正常');
  const rows = [...host.querySelectorAll('#dlgCmdStatus .cmd-metrics .set-row')];
  expect(rows.map((r) => r.querySelector('.rn')!.textContent)).toStrictEqual(
    ['包名', '版本', '运行时长', '提供者', '模型', 'Node.js', '平台', '内存'],
  );
  const memory = rows.find((r) => r.querySelector('.rn')!.textContent === '内存')!;
  expect(memory.querySelector('.mono')!.textContent).toBe('148 MB RSS');
  const provider = rows.find((r) => r.querySelector('.rn')!.textContent === '提供者')!;
  expect(provider.querySelector('.statuschip')!.textContent).toBe('Claude');
});

test('C04 /models 选中态经 current.model 派生（sel/aria-selected/ck/tag 只在选中项），showSearch = options > 6', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<CommandResultSup />);
  const opts = [...host.querySelectorAll('#cmdModelGrid .cmd-mopt')];
  expect(opts.length).toBe(7);
  const sel = opts.filter((o) => o.classList.contains('sel'));
  expect(sel.map((o) => o.getAttribute('data-mval'))).toStrictEqual(['claude-sonnet-4-5']);
  expect(sel[0]!.getAttribute('aria-selected')).toBe('true');
  expect(sel[0]!.querySelector('.cmd-mopt-r .ck')).toBeTruthy();
  expect(sel[0]!.querySelector('.cmd-mopt-tag')!.textContent).toBe('当前选中');
  for (const o of opts.filter((x) => !x.classList.contains('sel'))) {
    expect(o.getAttribute('aria-selected')).toBe('false');
    expect(o.querySelector('.ck')).toBeNull();
    expect(o.querySelector('.cmd-mopt-tag')).toBeNull();
  }
  // isCustom → 自定义徽标（Gateway 两项）
  expect(opts.filter((o) => o.querySelector('.cmd-mopt-r .statuschip'))
    .map((o) => o.getAttribute('data-mval'))).toStrictEqual(
    ['claude-sonnet-4-6', 'claude-haiku-4-5-gw'],
  );
  // showSearch（锚点 availableOptions.length > 6）：7 项 → 搜索框在场
  expect(host.querySelector('#dlgCmdModels .sup-search #modelSearch')).toBeTruthy();
});

test('C04 /models 提供者标签经 PROVIDER_LABELS 派生（当前模型条、搜索占位符）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<CommandResultSup />);
  expect(host.querySelector('#dlgCmdModels .cmd-active-bar .rs')!.textContent).toBe('当前模型 · Claude');
  const search = host.querySelector('#dlgCmdModels #modelSearch') as HTMLInputElement;
  expect(search.placeholder).toBe('搜索 Claude 模型…');
  expect(search.getAttribute('aria-label')).toBe('搜索 Claude 模型');
});
