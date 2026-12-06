// src/m3x/tests/chatSupplements.test.tsx —— 任务 10 批 10a：C03 模型库（ModelLibrarySup）与
// C04 命令结果弹窗（CommandResultSup）的 jsdom 半边。期望 DOM 从批准草案
// design-X1-412-sup-01-draft-c03-c06.html 的 C03/C04 段逐字手抄（2026-12-04 用户整体批准；
// 已随本批迁入 sup-01，两端同文）：
//   #dlgModelLib（C03，两状态分支同挂、由 #canvas[data-sup] 切片规则放出）；
//   #dlgCmdHelp / #dlgCmdStatus / #dlgCmdModels（C04 三屏）。
// 批 10b 追加（文件只追加）：C05 子代理面板（SubagentSup）与 C06 推理行（ReasoningSup）——
// 期望 DOM 从 sup-01 迁入段（= 批准草案 C05/C06 段逐字迁移）原样手抄，两端同文：
//   .sup-c05-collapsed / .sup-c05-open（C05 两状态分支同挂）；
//   .sup-c06-done / .sup-c06-stream（C06 两状态分支同挂）。
// 批 10c 追加（文件只追加）：C07 记忆引用（MemoryCitationsSup）、C08 压缩行（CompactionSup）、
// C09 任务通知（TaskNotificationSup）、C11 定时列表（ScheduledListSup，含 sup 化 #qcard）——
// 期望 DOM 从 sup-01 迁入段（= 批准草案 C07/C08/C09/C11 段逐字迁移）原样手抄，两端同文：
//   .sup-c07；.sup-c08-states / .sup-c08-summary；.sup-c09；
//   .sup-c11-only / .sup-c11-with-q / #qcard（.qcard.sup.sup-c11-qcard，批 10c 集成措施元素）。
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
import { ReasoningSup } from '@/m3x/chat/supplements/ReasoningSup'
import { SubagentSup } from '@/m3x/chat/supplements/SubagentSup'
import { MemoryCitationsSup } from '@/m3x/chat/supplements/MemoryCitationsSup'
import { CompactionSup } from '@/m3x/chat/supplements/CompactionSup'
import { TaskNotificationSup } from '@/m3x/chat/supplements/TaskNotificationSup'
import { ScheduledListSup } from '@/m3x/chat/supplements/ScheduledListSup'
// 批 10d 追加（文件只追加）：C12 附件与媒体（MessageMediaSup 三件）、C13 Markdown 扩展
// （MarkdownExtensionSup 三件）、C14 文件提及与输入历史（InputAssistSup 四件）、
// C16 加载更早（LoadAllMessagesSup 三件）——期望 DOM 从 sup-01 迁入段原样手抄，两端同文。
import { TranscriptMediaSup, ComposerAttachmentsSup, ImageLightboxSup } from '@/m3x/chat/supplements/MessageMediaSup'
import { MermaidSup, KatexSup, MdTableSup, MarkdownExtensionSup } from '@/m3x/chat/supplements/MarkdownExtensionSup'
import { MentionMenuSup, HistoryMenuSup, MentionMirrorSup, HistoryBadgeSup } from '@/m3x/chat/supplements/InputAssistSup'
import { LoadAllOverlaySup, LoadAllTranscriptSup, ScrollBottomSup } from '@/m3x/chat/supplements/LoadAllMessagesSup'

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


// ---------------- 批 10b：C05 子代理面板（SubagentSup）与 C06 推理行（ReasoningSup） ----------------

// —— sup-01 迁入段（= 批准草案 C05/C06 段）.sup-c05-collapsed 子树，原样手抄 ——
const DRAFT_C05_COLLAPSED_HTML = `
<div class="sup sup-c05-collapsed">
  <div class="msg-user">并行派几个子代理排查 Markdown 分块缓存、diff 行号映射和虚拟滚动边界</div>
  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md"><p>已按模块拆分子代理并行检查，下面汇总各子代理的当前进度（默认折叠，点击任意卡片展开时间线与结果）：</p></div>

      <!-- 状态 1：running -->
      <div class="toolcard tc-subagent tc-run">
        <button class="tc-head" data-toggle="" aria-expanded="false">
          <span class="tc-ic"><svg class="ic s16"><use href="#i-tree"/></svg></span>
          <span><span class="tc-name">Explore</span><span class="tc-sub" title="扫描 Markdown 分块缓存调用链"> / 扫描 Markdown 分块缓存调用链</span></span>
          <span class="tc-badge run"><svg class="ic spin"><use href="#i-loader"/></svg>运行中</span>
          <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
        </button>
        <div class="tc-body">
          <div class="sa-meta"><span class="prov-chip">claude-sonnet-4-5</span><span class="sa-meta-txt">已执行 2 步</span></div>
          <div class="sa-timeline">
            <div class="sa-note thinking"><svg class="ic"><use href="#i-sparkles"/></svg><span>先定位 StreamingMarkdown 在 MessageComponent 中的全部引用点。</span></div>
            <div class="toolcard tc-run">
              <button class="tc-head" data-toggle="" aria-expanded="false"><span class="tc-ic"><svg class="ic s16"><use href="#i-search"/></svg></span><span><span class="tc-name">Grep</span><span class="tc-sub"> StreamingMarkdown</span></span><span class="tc-badge run"><svg class="ic spin"><use href="#i-loader"/></svg>运行中</span><svg class="ic s18 tc-chev"><use href="#i-down"/></svg></button>
              <div class="tc-body"><div class="tc-out">搜索进行中…</div></div>
            </div>
          </div>
        </div>
      </div>

      <!-- 状态 2：completed + nickname（Codex spawn_agent 形状） -->
      <div class="toolcard tc-subagent">
        <button class="tc-head" data-toggle="" aria-expanded="false">
          <span class="tc-ic"><svg class="ic s16"><use href="#i-tree"/></svg></span>
          <span><span class="tc-name">Agent</span><span class="tc-sub" title="检查 diff 计算与行号映射"> / 检查 diff 计算与行号映射</span><span class="prov-chip sa-nick">codex-worker</span></span>
          <span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>4 次工具</span>
          <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
        </button>
        <div class="tc-body">
          <div class="sa-box"><div class="sa-box-t">结果</div><div class="md"><p>已完成 4 次工具调用，确认 <code>calculateDiff</code> 在空新行边界上与行号一致。</p></div></div>
        </div>
      </div>

      <!-- 状态 3：failed -->
      <div class="toolcard tc-subagent tc-bad">
        <button class="tc-head" data-toggle="" aria-expanded="false">
          <span class="tc-ic"><svg class="ic s16"><use href="#i-tree"/></svg></span>
          <span><span class="tc-name">Plan</span><span class="tc-sub" title="验证虚拟滚动边界条件"> / 验证虚拟滚动边界条件</span></span>
          <span class="tc-badge bad"><svg class="ic"><use href="#i-shield-alert"/></svg>失败</span>
          <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
        </button>
        <div class="tc-body">
          <div class="sa-box"><div class="sa-box-t">结果</div><div class="md"><p>基准脚本在隔离端口 <code>5174</code> 连接超时，请先确认 dev 服务已启动。</p></div></div>
        </div>
      </div>

      <!-- 状态 4：stopped -->
      <div class="toolcard tc-subagent tc-stopped">
        <button class="tc-head" data-toggle="" aria-expanded="false">
          <span class="tc-ic"><svg class="ic s16"><use href="#i-tree"/></svg></span>
          <span><span class="tc-name">Explore</span><span class="tc-sub" title="排查历史分支兼容代码"> / 排查历史分支兼容代码</span></span>
          <span class="tc-badge"><svg class="ic"><use href="#i-stop"/></svg>已停止</span>
          <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
        </button>
        <div class="tc-body">
          <div class="sa-meta"><span class="sa-meta-txt">用户中断了该子代理，已完成 1 次工具调用。</span></div>
        </div>
      </div>
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 .sup-c05-open 子树，原样手抄 ——
const DRAFT_C05_OPEN_HTML = `
<div class="sup sup-c05-open">
  <div class="msg-user">派一个 Explore 子代理把 Markdown 分块缓存和流式重渲染的调用链完整梳理出来</div>
  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="toolcard tc-subagent open">
        <button class="tc-head" data-toggle="" aria-expanded="true">
          <span class="tc-ic"><svg class="ic s16"><use href="#i-tree"/></svg></span>
          <span><span class="tc-name">Explore</span><span class="tc-sub" title="扫描 Markdown 分块缓存调用链"> / 扫描 Markdown 分块缓存调用链</span></span>
          <span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>5 次工具</span>
          <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
        </button>
        <div class="tc-body">
          <div class="sa-meta">
            <span class="prov-chip">claude-sonnet-4-5</span>
            <span class="sa-meta-txt">子代理时间线 · 复用主线程工具卡</span>
          </div>

          <div class="sa-box">
            <div class="sa-box-t">任务</div>
            <div class="sa-prompt">定位 src/modules/chat/transcript 下所有消费 StreamingMarkdown 的路径，确认 settled 块缓存失效触发点与重渲染边界，并汇总行号。</div>
          </div>

          <div class="sa-timeline">
            <div class="sa-note thinking">
              <svg class="ic"><use href="#i-sparkles"/></svg>
              <span>先检索 StreamingMarkdown 的导出符号，再读 MessageComponent 的调用方式与 memo 比较函数。</span>
            </div>

            <div class="toolcard">
              <button class="tc-head" data-toggle="" aria-expanded="false">
                <span class="tc-ic"><svg class="ic s16"><use href="#i-search"/></svg></span>
                <span><span class="tc-name">Grep</span><span class="tc-sub"> StreamingMarkdown</span></span>
                <span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>6 处</span>
                <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
              </button>
              <div class="tc-body">
                <div class="tc-out">src/modules/chat/transcript/StreamingMarkdown.tsx:42</div>
                <div class="tc-out">src/modules/chat/transcript/MessageComponent.tsx:252</div>
                <div class="tc-out">src/m3x/chat/Md.tsx:18</div>
              </div>
            </div>

            <div class="toolcard">
              <button class="tc-head" data-toggle="" aria-expanded="false">
                <span class="tc-ic"><svg class="ic s16"><use href="#i-file"/></svg></span>
                <span><span class="tc-name">Read</span><span class="tc-sub"> src/modules/chat/transcript/StreamingMarkdown.tsx</span></span>
                <span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>142 行</span>
                <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
              </button>
              <div class="tc-body">
                <div class="tc-out">已读取 L1–142 · settled/pending 分段在 splitStableBlocks 完成</div>
              </div>
            </div>

            <div class="sa-note">
              <svg class="ic"><use href="#i-chat"/></svg>
              <span>已确认代码块未闭合时整体落入 pending 段，闭合后迁入 settled 缓存，不会触发已提交块重挂载。</span>
            </div>

            <div class="sa-hidden-steps" id="saMoreSteps">
              <div class="toolcard">
                <button class="tc-head" data-toggle="" aria-expanded="false">
                  <span class="tc-ic"><svg class="ic s16"><use href="#i-file"/></svg></span>
                  <span><span class="tc-name">Read</span><span class="tc-sub"> src/modules/chat/tests/streamingMarkdown.test.ts</span></span>
                  <span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>96 行</span>
                  <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
                </button>
                <div class="tc-body"><div class="tc-out">12 条等价性断言全部覆盖闭合/未闭合围栏边界</div></div>
              </div>
            </div>

            <div class="sa-more-row">
              <button class="btn btn-text sm" type="button" id="saShowMoreBtn">显示其余 3 步</button>
              <span class="sa-trunc">另有 12 条更早步骤未包含</span>
            </div>
          </div>

          <div class="sa-box">
            <div class="sa-box-t">结果</div>
            <div class="md">
              <p>梳理完成：<code>StreamingMarkdown</code> 共 3 处生产引用，settled 段经 <code>memo</code> 锁定，仅当 <code>isStreaming</code> 为真且末段变更时更新 pending 容器。</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 .sup-c06-done 子树，原样手抄 ——
const DRAFT_C06_DONE_HTML = `
            <div class="sup sup-c06-done">
              <div class="msg-user">为什么切换主题时代码块偶尔闪一下旧高亮色？</div>

              <!-- 路径 A：独立思考消息（message.isThinking，展开态 + Markdown + 底部复制动作） -->
              <div class="msg-ai" style="--na:var(--a1)">
                <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
                <div class="ai-body">
                  <div class="toolcard tc-reason open">
                    <button class="tc-head" data-toggle="" aria-expanded="true">
                      <span class="tc-ic"><svg class="ic s16"><use href="#i-sparkles"/></svg></span>
                      <span><span class="rs-title">思考了 4 秒</span></span>
                      <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
                    </button>
                    <div class="tc-body">
                      <div class="rs-body">
                        <div class="md">
                          <p>先核对两条路径：<code>Markdown.tsx</code> 在 <code>useEffect</code> 里把 Prism 主题写进 <code>#cc-syntax-theme</code>，若规则里硬编码了十六进制色值，切换 <code>html[data-theme]</code> 时会比 CSS 变量慢一帧。</p>
                          <p>如果高亮规则全部引用 <code>var(--secondary)</code>、<code>var(--tertiary)</code> 与 <code>var(--on-surface-var)</code>，则随 <code>.theming</code> 同步过渡，不会闪屏。</p>
                        </div>
                        <div class="rs-actions">
                          <button class="icon-btn small" title="复制 Markdown" aria-label="复制思考内容（Markdown）"><svg class="ic s16"><use href="#i-copy"/></svg></button>
                          <button class="icon-btn small" title="复制纯文本" aria-label="复制思考内容（纯文本）"><svg class="ic s16"><use href="#i-check"/></svg></button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 路径 B：回答前置伴随推理（showThinking && message.reasoning，默认折叠态 + 紧接正文） -->
              <div class="msg-ai" style="--na:var(--a1)">
                <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
                <div class="ai-body">
                  <div class="toolcard tc-reason">
                    <button class="tc-head" data-toggle="" aria-expanded="false">
                      <span class="tc-ic"><svg class="ic s16"><use href="#i-sparkles"/></svg></span>
                      <span><span class="rs-title">思考了 6 秒</span></span>
                      <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
                    </button>
                    <div class="tc-body">
                      <div class="rs-body plain">检查 syntaxHighlightTheme.ts 与 s08-files.css：
1. .ed-code .k 使用 var(--secondary)，.s 使用 var(--tertiary)，.c 使用 var(--on-surface-var)
2. buildSyntaxTheme 改为直接输出 CSS 变量后，无需在主题切换时重写 style 标签。</div>
                    </div>
                  </div>
                  <div class="md">
                    <p>根因是旧版语法主题把具体色值写进了 <code>#cc-syntax-theme</code>，在主题切换时比 CSS 自定义属性晚一帧刷新。改为全部引用 SSOT 令牌（<code>--secondary</code> / <code>--tertiary</code> / <code>--on-surface-var</code>）后即可消除闪烁。</p>
                  </div>
                  <div class="msg-actions" style="opacity:1">
                    <button class="icon-btn small" title="复制 Markdown" aria-label="复制 Markdown"><svg class="ic s16"><use href="#i-copy"/></svg></button>
                    <button class="icon-btn small" title="复制纯文本" aria-label="复制纯文本"><svg class="ic s16"><use href="#i-check"/></svg></button>
                  </div>
                </div>
              </div>
            </div>
`;

// —— sup-01 迁入段 .sup-c06-stream 子树，原样手抄（rs-body.plain 的换行逐字——pre-wrap 像素判据）——
const DRAFT_C06_STREAM_HTML = `
            <div class="sup sup-c06-stream">
              <div class="msg-user">帮我核对一下 compact 档下 composer 两行工具条的 order 顺序</div>
              <div class="msg-ai" style="--na:var(--a1)">
                <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
                <div class="ai-body">
                  <div class="toolcard tc-reason tc-run open">
                    <button class="tc-head" data-toggle="" aria-expanded="true">
                      <span class="tc-ic"><svg class="ic s16"><use href="#i-sparkles"/></svg></span>
                      <span><span class="shimmer">正在思考…</span></span>
                      <span class="tc-badge run"><svg class="ic spin"><use href="#i-loader"/></svg>推理中</span>
                      <svg class="ic s18 tc-chev"><use href="#i-down"/></svg>
                    </button>
                    <div class="tc-body">
                      <div class="rs-body plain">对照 s21-x1r412.css 第 177–193 行：
第一行按 order 1–4 依次是附件、Token、斜杠命令、权限模式，由 .gap (order:5, flex:1 1 100%) 强制换行；
第二行左侧是模型选择（order:6, max-width:58%），右侧是发送 splitbtn（order:7, margin-left:auto）……<span class="caret" aria-hidden="true"></span></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
`;

// 层壳与静息 DOM 契约（比对根 = #transcript，parity 状态同口径；四个 .sup 同挂）

test('SubagentSup 层壳：两 .sup 同挂（sup-c05-collapsed / sup-c05-open，可见性由 #canvas[data-sup] 切片规则决定）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<SubagentSup />);
  const sups = [...host.querySelectorAll(':scope > div')];
  expect(sups.map((d) => d.className)).toStrictEqual(['sup sup-c05-collapsed', 'sup sup-c05-open']);
  for (const d of sups) {
    expect(d.querySelector('.msg-ai')!.getAttribute('style')).toBe('--na:var(--a1)');
  }
});

test('SubagentSup DOM 与 sup-01 迁入段手抄逐树相等（折叠四态 / 展开时间线）', () => {
  expect(rendered(<SubagentSup />, '.sup-c05-collapsed')).toBe(hand(DRAFT_C05_COLLAPSED_HTML));
  expect(rendered(<SubagentSup />, '.sup-c05-open')).toBe(hand(DRAFT_C05_OPEN_HTML));
});

test('ReasoningSup 层壳：两 .sup 同挂（sup-c06-done / sup-c06-stream，sup-01 同机制）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ReasoningSup />);
  const sups = [...host.querySelectorAll(':scope > div')];
  expect(sups.map((d) => d.className)).toStrictEqual(['sup sup-c06-done', 'sup sup-c06-stream']);
});

test('ReasoningSup DOM 与 sup-01 迁入段手抄逐树相等（稳态双路径 / 流式）', () => {
  expect(rendered(<ReasoningSup />, '.sup-c06-done')).toBe(hand(DRAFT_C06_DONE_HTML));
  expect(rendered(<ReasoningSup />, '.sup-c06-stream')).toBe(hand(DRAFT_C06_STREAM_HTML));
});

test('C05 两状态分支同挂：折叠态 aria-expanded=false ×4，展开态时间线卡 aria-expanded=true（组件零开合状态）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<SubagentSup />);
  const collapsed = host.querySelector('.sup-c05-collapsed')!;
  const open = host.querySelector('.sup-c05-open')!;
  for (const b of [...collapsed.querySelectorAll('.tc-head')]) {
    expect(b.getAttribute('aria-expanded')).toBe('false');
  }
  expect(open.querySelector('.toolcard.tc-subagent > .tc-head')!.getAttribute('aria-expanded')).toBe('true');
  // 展开态的时间线工具卡仍为常闭（.sa-timeline .toolcard:not(.open) 折叠规则由切片承担）
  for (const b of [...open.querySelectorAll('.sa-timeline .tc-head')]) {
    expect(b.getAttribute('aria-expanded')).toBe('false');
  }
});

// ---------------- C05 数据形状派生（锚点 SubagentPanel：status / type / nickname / toolsCount） ----------------

test('C05 四态经 status 派生左缘 class 与徽标（running/completed+次数/failed/stopped）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<SubagentSup />);
  const cards = [...host.querySelectorAll('.sup-c05-collapsed .toolcard.tc-subagent')];
  expect(cards.map((c) => c.className)).toStrictEqual([
    'toolcard tc-subagent tc-run',
    'toolcard tc-subagent',
    'toolcard tc-subagent tc-bad',
    'toolcard tc-subagent tc-stopped',
  ]);
  const badges = cards.map((c) => {
    const b = c.querySelector('.tc-badge')!;
    return { class: b.className, text: b.textContent };
  });
  expect(badges).toStrictEqual([
    { class: 'tc-badge run', text: '运行中' },
    { class: 'tc-badge ok', text: '4 次工具' },
    { class: 'tc-badge bad', text: '失败' },
    { class: 'tc-badge', text: '已停止' },
  ]);
  // 徽标图标随状态派生（run → spin loader；completed → check；failed → shield-alert；stopped → stop）
  expect(cards[0]!.querySelector('.tc-badge .ic.spin use')!.getAttribute('href')).toBe('#i-loader');
  expect(cards[1]!.querySelector('.tc-badge use')!.getAttribute('href')).toBe('#i-check');
  expect(cards[2]!.querySelector('.tc-badge use')!.getAttribute('href')).toBe('#i-shield-alert');
  expect(cards[3]!.querySelector('.tc-badge use')!.getAttribute('href')).toBe('#i-stop');
});

test('C05 type 缺省回退 Agent；昵称胶囊只在 name !== type 时出现（Codex spawn_agent 形状）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <SubagentSup
      cards={[
        // type 缺省 → 回退 'Agent'；name !== type → .prov-chip.sa-nick 昵称胶囊
        { status: 'completed', name: 'codex-worker', toolsCount: 4, resultMd: [[{ text: 'r' }]] },
        // name === type → 无胶囊（草案状态 1/3/4 形状）
        { status: 'running', type: 'Explore', name: 'Explore', steps: 2, timeline: [
          { kind: 'thinking', icon: 'i-sparkles', text: 't' },
        ] },
      ]}
    />,
  );
  const cards = [...host.querySelectorAll('.toolcard.tc-subagent')];
  expect(cards[0]!.querySelector('.tc-name')!.textContent).toBe('Agent');
  expect(cards[0]!.querySelector('.prov-chip.sa-nick')!.textContent).toBe('codex-worker');
  expect(cards[1]!.querySelector('.tc-name')!.textContent).toBe('Explore');
  expect(cards[1]!.querySelector('.sa-nick')).toBeNull();
});

test('C05 completed 徽标缺省回退「完成」（data-note：显示工具次数或完成）；running 步数经模板派生', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <SubagentSup
      cards={[
        { status: 'completed', resultMd: [[{ text: 'r' }]] },
        { status: 'running', type: 'Explore', steps: 5, timeline: [] },
      ]}
    />,
  );
  const cards = [...host.querySelectorAll('.toolcard.tc-subagent')];
  expect(cards[0]!.querySelector('.tc-badge')!.textContent).toBe('完成');
  expect(cards[1]!.querySelector('.sa-meta-txt')!.textContent).toBe('已执行 5 步');
});

test('C05 分页与截断标签经计数派生（锚点 INITIALLY_RENDERED_ACTIVITIES / untransmittedCount）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <SubagentSup openCard={{ timeline: [], hiddenSteps: [], moreCount: 7, untransmittedCount: 4 }} />,
  );
  expect(host.querySelector('#saShowMoreBtn')!.textContent).toBe('显示其余 7 步');
  expect(host.querySelector('.sa-trunc')!.textContent).toBe('另有 4 条更早步骤未包含');
  // 隐藏段容器在 DOM（.sa-hidden-steps 常闭，由 saShowMoreBtn 的产品接线放出）
  expect(host.querySelector('#saMoreSteps')!.className).toBe('sa-hidden-steps');
});

// ---------------- C06 数据形状派生（锚点 Reasoning：duration → 标题；isStreaming → shimmer/caret） ----------------

test('C06 标题「思考了 N 秒」经秒数派生（锚点 Thought for N seconds；单串模板单文本节点）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ReasoningSup activeSeconds={9} collapsedSeconds={2} />);
  const titles = [...host.querySelectorAll('.sup-c06-done .rs-title')];
  expect(titles.map((t) => t.textContent)).toStrictEqual(['思考了 9 秒', '思考了 2 秒']);
  // 两路径的展开语义：路径 A 展开、路径 B 折叠（草案 aria-expanded 逐字）
  expect(titles[0]!.closest('.toolcard')!.className).toContain('open');
  expect(titles[1]!.closest('.toolcard')!.className).not.toContain('open');
});

test('C06 流式态：shimmer 标题 + 推理中徽标 + 文末 .caret（锚点 isStreaming，动效由 freeze 定格）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ReasoningSup streamingBody={'思考中…'} />);
  const card = host.querySelector('.sup-c06-stream .toolcard')!;
  expect(card.className).toBe('toolcard tc-reason tc-run open');
  expect(card.querySelector('.shimmer')!.textContent).toBe('正在思考…');
  expect(card.querySelector('.tc-badge.run')!.textContent).toBe('推理中');
  const body = card.querySelector('.rs-body.plain')!;
  expect(body.textContent).toBe('思考中…');
  expect(body.querySelector('.caret')!.getAttribute('aria-hidden')).toBe('true');
  // caret 之后的空白由 plain 串自身携带（草案逐字：正文直接以 …… 接 caret，无插入空白）
  expect(body.childNodes[body.childNodes.length - 1]!.nodeType).toBe(1);
});

// ---------------- 批 10c：C07 记忆引用 + C08 压缩行 + C09 任务通知 + C11 定时列表 ----------------
// 期望 DOM 从 sup-01 迁入段（= 批准草案 c07-c11 逐字迁移，2026-12-05 用户整体批准）原样手抄，
// 两端同文；与迁入段的程序化比对（6 个 .sup 块 + qcard，lane5-report-batch10c.md）归零后取文。

// —— sup-01 迁入段 .sup-c07 子树，原样手抄 ——
const DRAFT_C07_HTML = `
<div class="sup sup-c07">
  <div class="msg-user">结合之前记过的部署约束，先说明这次为什么跳过旧镜像重建，再给我列一个容器预置计划</div>

  <!-- 助手回复 1：普通 Markdown 回复 + 展开态记忆引用（多条：含带 note / 无 note / 长路径） -->
  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md">
        <p>上次排障时已经确认基础层依赖没有变化，直接复用已签名缓存能把构建耗时从 6 分钟压到 40 秒以内，同时避开内网镜像源的偶发限流。</p>
      </div>
      <div class="mc-wrap open" data-mc>
        <button class="mc-trigger" type="button" aria-expanded="true">
          <svg class="ic"><use href="#i-archive"/></svg>
          <span>引用了 3 条记忆</span>
          <svg class="ic mc-chev"><use href="#i-chev-r"/></svg>
        </button>
        <ul class="mc-list">
          <li class="mc-item">
            <span class="mc-src">MEMORY.md:137-142</span>
            <span class="mc-note">复用已验证的容器预置参数与缓存层策略</span>
          </li>
          <li class="mc-item">
            <span class="mc-src">notes/deploy.md:4-9</span>
          </li>
          <li class="mc-item">
            <span class="mc-src">.codex/memories/workspace/registry-rate-limit-mitigation.md:18-31</span>
            <span class="mc-note">内网镜像源限流阈值与回退镜像配置记录</span>
          </li>
        </ul>
      </div>
      <div class="msg-actions" style="opacity:1">
        <button class="icon-btn small" title="复制 Markdown" aria-label="复制 Markdown"><svg class="ic s16"><use href="#i-copy"/></svg></button>
        <button class="icon-btn small" title="复制纯文本" aria-label="复制纯文本"><svg class="ic s16"><use href="#i-check"/></svg></button>
      </div>
    </div>
  </div>

  <!-- 助手回复 2：计划卡 + 折叠态记忆引用（验证 MessageComponent.tsx:381 普通回复与计划卡双挂载） -->
  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="plan-card">
        <div class="pc-t"><svg class="ic s18"><use href="#i-checklist"/></svg>容器预置执行计划</div>
        <ol>
          <li>复用已验证的基础镜像缓存层，跳过 <code>apt-get</code> 全量重建</li>
          <li>挂载只读凭据卷并校验 <code>HEALTHCHECK</code> 探针端口</li>
          <li>执行增量迁移后切换流量并保留上一版本快照</li>
        </ol>
      </div>
      <div class="mc-wrap" data-mc>
        <button class="mc-trigger" type="button" aria-expanded="false">
          <svg class="ic"><use href="#i-archive"/></svg>
          <span>引用了 1 条记忆</span>
          <svg class="ic mc-chev"><use href="#i-chev-r"/></svg>
        </button>
        <ul class="mc-list">
          <li class="mc-item">
            <span class="mc-src">MEMORY.md:1-2</span>
            <span class="mc-note">沿用先前验证过的发布前检查步骤</span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 .sup-c08-states 子树，原样手抄 ——
const DRAFT_C08_STATES_HTML = `
<div class="sup sup-c08-states">
  <div class="msg-user">前面已经定位完三轮日志，先压缩一下上下文再继续改测试</div>

  <!-- 相态 1：done + 折叠态「完整摘要」（点击可真实展开） -->
  <div class="cmp-block" role="separator" aria-label="上下文压缩记录">
    <div class="cmp-line">
      <span class="cmp-pill">
        <span class="cmp-dot" aria-hidden="true"></span>
        <span class="cmp-txt">已压缩 · 手动 · <span class="mono">335k → 10k tokens</span> · <span class="mono">2m 22s</span></span>
      </span>
    </div>
    <details class="cmp-details">
      <summary class="cmp-summary">
        <svg class="ic"><use href="#i-chev-r"/></svg>
        <span>完整摘要</span>
      </summary>
      <div class="cmp-summary-body">
        <div class="md">
          <p>已保留当前分支 <code>feat/m3x-p5-chat</code> 的修改上下文与未完成测试项，折叠早先 48 轮原始日志输出。</p>
        </div>
      </div>
    </details>
  </div>

  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md"><p>上下文已压缩完成，现在继续补齐边界用例。</p></div>
    </div>
  </div>

  <!-- 相态 2：running（脉冲进行中） -->
  <div class="cmp-block" role="status" aria-live="polite">
    <div class="cmp-line">
      <span class="cmp-pill running">
        <span class="cmp-dot" aria-hidden="true"></span>
        <span class="cmp-txt">正在压缩上下文…</span>
      </span>
    </div>
  </div>

  <!-- 相态 3：failed（错误高对比） -->
  <div class="cmp-block" role="status">
    <div class="cmp-line">
      <span class="cmp-pill failed">
        <span class="cmp-dot" aria-hidden="true"></span>
        <span class="cmp-txt">压缩失败：上下文仍超出模型窗口上限</span>
      </span>
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 .sup-c08-summary 子树，原样手抄 ——
const DRAFT_C08_SUMMARY_HTML = `
<div class="sup sup-c08-summary">
  <div class="msg-user">继续处理剩余的 Markdown 分段缓存和 diff 行号回归</div>

  <div class="cmp-block" role="separator" aria-label="上下文压缩记录与完整摘要">
    <div class="cmp-line">
      <span class="cmp-pill">
        <span class="cmp-dot" aria-hidden="true"></span>
        <span class="cmp-txt">已压缩 · 自动 · <span class="mono">1.2M → 18k tokens</span> · <span class="mono">45s</span></span>
      </span>
    </div>
    <details class="cmp-details" open>
      <summary class="cmp-summary">
        <svg class="ic"><use href="#i-chev-r"/></svg>
        <span>完整摘要</span>
      </summary>
      <div class="cmp-summary-body">
        <div class="md">
          <p><strong>会话目标</strong>：在 <code>feat/m3x-p5-chat</code> 完成流式 Markdown 分段缓存与 diff 行号回归验证。</p>
          <ul>
            <li><strong>已完成</strong>：定位 <code>StreamingMarkdown.tsx</code> 末段围栏未闭合导致的重挂载点，补齐 <code>splitStableBlocks</code> 单元测试。</li>
            <li><strong>关键约束</strong>：保持 <code>src/modules/chat/**</code> 逻辑锚点只读，仅在 <code>src/m3x/chat/**</code> 侧适配渲染层。</li>
            <li><strong>下一步</strong>：核对空新行 diff 边界并复跑 <code>npm run parity</code>。</li>
          </ul>
        </div>
      </div>
    </details>
  </div>

  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md"><p>已承接上方摘要，接下来直接检查 <code>calculateDiff</code> 在空新行处的行号偏移。</p></div>
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 .sup-c09 子树，原样手抄 ——
const DRAFT_C09_HTML = `
<div class="sup sup-c09">
  <div class="msg-user">把全量 parity 校验和长日志扫描丢到后台任务跑，跑完直接给我结论</div>

  <!-- 任务通知 1：completed（绿态） + 紧随其后的普通助手结果消息（useChatMessages.ts:342-349） -->
  <div class="tn-row ok" role="status">
    <span class="tn-dot" aria-hidden="true"></span>
    <span class="tn-tag">已完成</span>
    <span class="tn-text">后台任务已完成：扫描 src/modules/chat 全部 24 个测试文件与设计切片引用</span>
  </div>

  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md">
        <p>后台扫描已完成：24 个测试文件中 23 项直接通过，仅 <code>compactionRows.test.ts</code> 的旧夹具需要核对空摘要回退文案，未发现跨模块非法导入。</p>
      </div>
    </div>
  </div>

  <!-- 任务通知 2：非 completed（琥珀态：锚点 taskStatus !== 'completed' 分支） -->
  <div class="tn-row warn" role="status">
    <span class="tn-dot" aria-hidden="true"></span>
    <span class="tn-tag">已中止</span>
    <span class="tn-text">后台任务未正常完成：隔离端口 5174 在 60 秒内未就绪，已自动终止基准采集进程</span>
  </div>
</div>
`;

// —— sup-01 迁入段 .sup-c11-only 子树，原样手抄 ——
const DRAFT_C11_ONLY_HTML = `
<div class="sup sched-list sup-c11-only" data-sched-group="only" aria-label="定时发送列表">
  <div class="sched-card" data-sched-item>
    <span class="sched-ic" aria-hidden="true"><svg class="ic"><use href="#i-clock"/></svg></span>
    <div class="sched-body">
      <span class="sched-meta">将于 2026/12/02 22:30 发送</span>
      <span class="sched-msg">跑完夜间构建后检查一次 npm run parity 汇总并输出失败列表</span>
    </div>
    <button class="icon-btn small sched-x" type="button" data-sched-dismiss title="取消定时消息" aria-label="取消定时消息"><svg class="ic s16"><use href="#i-close"/></svg></button>
  </div>
  <div class="sched-card" data-sched-item>
    <span class="sched-ic" aria-hidden="true"><svg class="ic"><use href="#i-clock"/></svg></span>
    <div class="sched-body">
      <span class="sched-meta">将于 2026/12/03 09:00 发送</span>
      <span class="sched-msg">汇总 feat/m3x-p5-chat 分支本周已合入 commit 与第二批补稿评审遗留项，准备晨会同步给前端与设计同学</span>
    </div>
    <button class="icon-btn small sched-x" type="button" data-sched-dismiss title="取消定时消息" aria-label="取消定时消息"><svg class="ic s16"><use href="#i-close"/></svg></button>
  </div>
  <div class="sched-card failed" data-sched-item>
    <span class="sched-ic" aria-hidden="true"><svg class="ic"><use href="#i-shield-alert"/></svg></span>
    <div class="sched-body">
      <span class="sched-meta">未发送 — 提供者会话连接已超时</span>
      <span class="sched-msg">检查 staging 环境健康探针并拉取最近 50 行错误日志</span>
    </div>
    <button class="icon-btn small sched-x" type="button" data-sched-dismiss title="关闭失败提示" aria-label="关闭失败提示"><svg class="ic s16"><use href="#i-close"/></svg></button>
  </div>
  <button class="btn btn-outlined sm sched-reset" type="button" data-sched-reset>恢复演示定时消息</button>
</div>
`;

// —— sup-01 迁入段 .sup-c11-with-q 子树，原样手抄 ——
const DRAFT_C11_WITHQ_HTML = `
<div class="sup sched-list sup-c11-with-q" data-sched-group="withq" aria-label="定时发送列表">
  <div class="sched-card" data-sched-item>
    <span class="sched-ic" aria-hidden="true"><svg class="ic"><use href="#i-clock"/></svg></span>
    <div class="sched-body">
      <span class="sched-meta">将于 2026/12/02 22:30 发送</span>
      <span class="sched-msg">跑完夜间构建后检查一次 npm run parity 汇总并输出失败列表</span>
    </div>
    <button class="icon-btn small sched-x" type="button" data-sched-dismiss title="取消定时消息" aria-label="取消定时消息"><svg class="ic s16"><use href="#i-close"/></svg></button>
  </div>
  <div class="sched-card failed" data-sched-item>
    <span class="sched-ic" aria-hidden="true"><svg class="ic"><use href="#i-shield-alert"/></svg></span>
    <div class="sched-body">
      <span class="sched-meta">未发送 — 提供者会话连接已超时</span>
      <span class="sched-msg">检查 staging 环境健康探针并拉取最近 50 行错误日志</span>
    </div>
    <button class="icon-btn small sched-x" type="button" data-sched-dismiss title="关闭失败提示" aria-label="关闭失败提示"><svg class="ic s16"><use href="#i-close"/></svg></button>
  </div>
  <button class="btn btn-outlined sm sched-reset" type="button" data-sched-reset>恢复演示定时消息</button>
</div>
`;

// —— sup-01 迁入段 sup 化 #qcard（批 10c 集成措施：SSOT 既有元素加 .sup .sup-c11-qcard），原样手抄 ——
const DRAFT_C11_QCARD_HTML = `
<div class="qcard sup sup-c11-qcard" id="qcard"><svg class="ic s18" style="color:var(--on-surface-var)"><use href="#i-clock"/></svg><span class="qc-t"><span class="qc-msg" id="qMsg">排队中 · 顺便补一条 compact 档 412px 下的堆叠截图</span></span><button class="icon-btn small" id="qSteer" title="转向：插话打断当前回合" aria-label="转向"><svg class="ic s16"><use href="#i-bolt"/></svg></button></div>
`;

// ---------------- 批 10c 层壳与静息 DOM 契约 ----------------

test('MemoryCitationsSup 层壳：.sup-c07 单挂（可见性由 #canvas[data-sup] 切片规则决定）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<MemoryCitationsSup />);
  const sup = host.firstElementChild!;
  expect(sup.className).toBe('sup sup-c07');
  expect([...host.querySelectorAll('.msg-ai')].length).toBe(2);
});

test('MemoryCitationsSup DOM 与 sup-01 迁入段手抄逐树相等（展开态 3 条 + 计划卡折叠态 1 条）', () => {
  expect(rendered(<MemoryCitationsSup />, '.sup-c07')).toBe(hand(DRAFT_C07_HTML));
});

test('CompactionSup 层壳：两 .sup 同挂（sup-c08-states / sup-c08-summary，sup-01 同机制）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<CompactionSup />);
  expect([...host.querySelectorAll(':scope > div')].map((d) => d.className)).toStrictEqual([
    'sup sup-c08-states',
    'sup sup-c08-summary',
  ]);
});

test('CompactionSup DOM 与 sup-01 迁入段手抄逐树相等（三态 / 摘要展开）', () => {
  expect(rendered(<CompactionSup />, '.sup-c08-states')).toBe(hand(DRAFT_C08_STATES_HTML));
  expect(rendered(<CompactionSup />, '.sup-c08-summary')).toBe(hand(DRAFT_C08_SUMMARY_HTML));
});

test('TaskNotificationSup 层壳：.sup-c09 单挂（sup-01 同机制）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<TaskNotificationSup />);
  expect(host.firstElementChild!.className).toBe('sup sup-c09');
});

test('TaskNotificationSup DOM 与 sup-01 迁入段手抄逐树相等（绿态 + 伴随结果消息 + 琥珀态）', () => {
  expect(rendered(<TaskNotificationSup />, '.sup-c09')).toBe(hand(DRAFT_C09_HTML));
});

test('ScheduledListSup 层壳：两 .sched-list 与 sup 化 #qcard 同挂（qcard 仅 c11-scheduled-with-qcard 放出）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ScheduledListSup />);
  expect([...host.querySelectorAll(':scope > div')].map((d) => `${d.id ? '#' + d.id : ''} ${d.className}`.trim())).toStrictEqual([
    'sup sched-list sup-c11-only',
    'sup sched-list sup-c11-with-q',
    '#qcard qcard sup sup-c11-qcard',
  ]);
});

test('ScheduledListSup DOM 与 sup-01 迁入段手抄逐树相等（only 三卡 / withq 两卡 + qcard）', () => {
  expect(rendered(<ScheduledListSup />, '.sup-c11-only')).toBe(hand(DRAFT_C11_ONLY_HTML));
  expect(rendered(<ScheduledListSup />, '.sup-c11-with-q')).toBe(hand(DRAFT_C11_WITHQ_HTML));
  expect(rendered(<ScheduledListSup />, '#qcard')).toBe(hand(DRAFT_C11_QCARD_HTML));
});

// ---------------- 批 10c 数据形状派生（锚点 MemoryCitations / CompactionInfo / taskStatus / ScheduledMessage） ----------------

test('C07 触发器文案经条数派生（引用了 N 条记忆——单串模板；note 可选，无 note 条目只有 mc-src）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <MemoryCitationsSup
      replies={[
        { citations: [{ source: 'A.md:1-2', note: 'n1' }, { source: 'B.md:3-4' }] },
        { plan: { title: 'T', items: [[{ text: 'x' }]] }, citations: [{ source: 'C.md:5-6' }] },
      ]}
    />,
  );
  const triggers = [...host.querySelectorAll('.mc-trigger > span')];
  expect(triggers.map((t) => t.textContent)).toStrictEqual(['引用了 2 条记忆', '引用了 1 条记忆']);
  const items = [...host.querySelectorAll('.mc-item')];
  expect(items[1]!.querySelectorAll('.mc-src').length).toBe(1);
  expect(items[1]!.querySelector('.mc-note')).toBeNull();
  expect(items[0]!.querySelector('.mc-note')!.textContent).toBe('n1');
  // 锚点 citations.length === 0 → 不挂 mc-wrap（MemoryCitations 返回 null 的形状）
  const empty = document.createElement('div');
  empty.innerHTML = renderToStaticMarkup(<MemoryCitationsSup replies={[{ citations: [] }]} />);
  expect(empty.querySelector('.mc-wrap')).toBeNull();
});

test('C07 开合形态经 open prop 声明（mc-wrap.open + aria-expanded；锚点 isOpen 的静态两形态）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <MemoryCitationsSup
      replies={[
        { citations: [{ source: 'A:1' }], open: true },
        { citations: [{ source: 'B:1' }] },
      ]}
    />,
  );
  const wraps = [...host.querySelectorAll('.mc-wrap')];
  expect(wraps[0]!.className).toBe('mc-wrap open');
  expect(wraps[0]!.querySelector('.mc-trigger')!.getAttribute('aria-expanded')).toBe('true');
  expect(wraps[1]!.className).toBe('mc-wrap');
  expect(wraps[1]!.querySelector('.mc-trigger')!.getAttribute('aria-expanded')).toBe('false');
});

test('C08 相态经 phase 派生胶囊类与 role（done=separator / running=status+polite / failed=status）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<CompactionSup />);
  const pills = [...host.querySelectorAll('.sup-c08-states .cmp-pill')];
  expect(pills.map((p) => p.className)).toStrictEqual(['cmp-pill', 'cmp-pill running', 'cmp-pill failed']);
  const blocks = [...host.querySelectorAll('.sup-c08-states .cmp-block')];
  expect(blocks[0]!.getAttribute('role')).toBe('separator');
  expect(blocks[0]!.getAttribute('aria-label')).toBe('上下文压缩记录');
  expect(blocks[1]!.getAttribute('role')).toBe('status');
  expect(blocks[1]!.getAttribute('aria-live')).toBe('polite');
  expect(blocks[2]!.getAttribute('aria-live')).toBeNull();
  // 摘要 <details> 的开合形态由 open prop 声明（原生属性，无 JS 开合）
  expect(blocks[0]!.querySelector('.cmp-details')!.hasAttribute('open')).toBe(false);
  expect(host.querySelector('.sup-c08-summary .cmp-details')!.hasAttribute('open')).toBe(true);
});

test('C08 胶囊指标段 .mono 与摘要 strong/ul/code 经 run 派生（run 边界 = 草案源码文本节点）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<CompactionSup />);
  const txt = host.querySelector('.sup-c08-states .cmp-txt')!;
  expect([...txt.childNodes].filter((n) => n.nodeType === 1).map((n) => (n as Element).className)).toStrictEqual(['mono', 'mono']);
  expect(txt.textContent).toBe('已压缩 · 手动 · 335k → 10k tokens · 2m 22s');
  const strongs = [...host.querySelectorAll('.sup-c08-summary .cmp-summary-body strong')];
  expect(strongs.map((s) => s.textContent)).toStrictEqual(['会话目标', '已完成', '关键约束', '下一步']);
  expect(host.querySelectorAll('.sup-c08-summary .cmp-summary-body li').length).toBe(3);
});

test('C09 行态与徽标经 completed 派生（已完成/已中止缺省；tag 可覆盖；failed 归琥珀态——批准草案既定取舍）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <TaskNotificationSup
      entries={[
        { row: { completed: true, text: 'a' } },
        { row: { completed: false, text: 'b' } },
        { row: { completed: false, text: 'c', tag: '已失败' } },
      ]}
    />,
  );
  const rows = [...host.querySelectorAll('.tn-row')];
  expect(rows.map((r) => r.className)).toStrictEqual(['tn-row ok', 'tn-row warn', 'tn-row warn']);
  expect(rows.map((r) => r.querySelector('.tn-tag')!.textContent)).toStrictEqual(['已完成', '已中止', '已失败']);
  expect(rows.map((r) => r.getAttribute('role'))).toStrictEqual(['status', 'status', 'status']);
});

test('C11 meta 与关闭钮文案经 status 派生（将于 N 发送 / 未发送 — reason；取消 / 关闭；图标 clock / shield-alert）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <ScheduledListSup
      onlyCards={[
        { status: 'pending', when: '2030/01/01 08:00', message: 'm1' },
        { status: 'failed', reason: '端口不通', message: 'm2' },
      ]}
      withQCards={[]}
    />,
  );
  const cards = [...host.querySelectorAll('.sup-c11-only .sched-card')];
  expect(cards.map((c) => c.className)).toStrictEqual(['sched-card', 'sched-card failed']);
  expect(cards.map((c) => c.querySelector('.sched-meta')!.textContent)).toStrictEqual([
    '将于 2030/01/01 08:00 发送',
    '未发送 — 端口不通',
  ]);
  expect(cards.map((c) => c.querySelector('.sched-x')!.getAttribute('title'))).toStrictEqual(['取消定时消息', '关闭失败提示']);
  expect(cards.map((c) => c.querySelector('.sched-ic use')!.getAttribute('href'))).toStrictEqual(['#i-clock', '#i-shield-alert']);
  // withq 列表可为空（卡片缺省但恢复钮仍在——DOM 契约常挂）
  const withq = host.querySelector('.sup-c11-with-q')!;
  expect(withq.querySelectorAll('.sched-card').length).toBe(0);
  expect(withq.querySelector('.sched-reset')!.textContent).toBe('恢复演示定时消息');
});

// ==================== 批 10d：C12 附件与媒体 + C13 Markdown 扩展 + C14 文件提及与输入历史 + C16 加载更早 ====================
// 期望 DOM 从 sup-01 迁入段（= 批准草案 C12/C13/C14/C16 段逐字迁移）原样手抄，两端同文：
//   .sup-c12-tx / .sup-c12-att / .sup-c12-lb（C12 三态，分居 #transcript / .comp-top / #canvas 层）；
//   .sup-c13-mermaid / .sup-c13-katex / .sup-c13-table（C13 三态，#transcript 内）；
//   #c14MentionMenu / #c14HistoryMenu（c14 弹层）+ #c14Mirror / #c14HistBox（inputcard 内联件）；
//   .sup-c16-loadall / .sup-c16-loadall-done（sticky 浮层）+ .sup-c16-long / .sup-c16-full（转录两态）
//   + .sup-c16-scrollbtn（composer 顶缘浮钮）。

// —— sup-01 迁入段 C12_TX 对应子树，原样手抄 ——
const DRAFT_C12_TX_HTML = `
<div class="sup sup-c12-tx">
  <div class="c12-user-turn">
    <div class="c12-u-imgs" aria-label="用户附加图片">
      <button class="c12-img-thumb" type="button" data-lb-open data-lb-title="canvas-l2-layout.png" data-lb-meta="640 × 400 · PNG · 184 KB" data-lb-src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20640%20400%22%3E%20%3Cdefs%3E%20%3ClinearGradient%20id%3D%22bg1%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23e8f0e0%22%2F%3E%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23d4e3c5%22%2F%3E%20%3C%2FlinearGradient%3E%20%3C%2Fdefs%3E%20%3Crect%20width%3D%22640%22%20height%3D%22400%22%20rx%3D%2218%22%20fill%3D%22url(%23bg1)%22%2F%3E%20%3Crect%20x%3D%2220%22%20y%3D%2218%22%20width%3D%22600%22%20height%3D%2242%22%20rx%3D%2221%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Ccircle%20cx%3D%2244%22%20cy%3D%2239%22%20r%3D%229%22%20fill%3D%22%232e7d43%22%2F%3E%20%3Crect%20x%3D%2264%22%20y%3D%2233%22%20width%3D%22120%22%20height%3D%2212%22%20rx%3D%226%22%20fill%3D%22%2320351f%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%22460%22%20y%3D%2229%22%20width%3D%2270%22%20height%3D%2220%22%20rx%3D%2210%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22540%22%20y%3D%2229%22%20width%3D%2264%22%20height%3D%2220%22%20rx%3D%2210%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Crect%20x%3D%2232%22%20y%3D%2284%22%20width%3D%22270%22%20height%3D%22136%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%232e7d43%22%20stroke-width%3D%222%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22102%22%20width%3D%22130%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%2320351f%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22126%22%20width%3D%22210%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.45%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22144%22%20width%3D%22175%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22176%22%20width%3D%2284%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22144%22%20y%3D%22176%22%20width%3D%2276%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22336%22%20y%3D%2284%22%20width%3D%22272%22%20height%3D%22136%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22102%22%20width%3D%22142%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%2320351f%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22126%22%20width%3D%22218%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.45%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22144%22%20width%3D%22160%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22176%22%20width%3D%2296%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Crect%20x%3D%2232%22%20y%3D%22242%22%20width%3D%22576%22%20height%3D%22130%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22264%22%20width%3D%22160%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%232e7d43%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22290%22%20width%3D%22520%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.4%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22310%22%20width%3D%22460%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.3%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22330%22%20width%3D%22380%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.25%22%2F%3E%20%3C%2Fsvg%3E" aria-label="展开 canvas-l2-layout.png">
        <img src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20640%20400%22%3E%20%3Cdefs%3E%20%3ClinearGradient%20id%3D%22bg1%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23e8f0e0%22%2F%3E%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23d4e3c5%22%2F%3E%20%3C%2FlinearGradient%3E%20%3C%2Fdefs%3E%20%3Crect%20width%3D%22640%22%20height%3D%22400%22%20rx%3D%2218%22%20fill%3D%22url(%23bg1)%22%2F%3E%20%3Crect%20x%3D%2220%22%20y%3D%2218%22%20width%3D%22600%22%20height%3D%2242%22%20rx%3D%2221%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Ccircle%20cx%3D%2244%22%20cy%3D%2239%22%20r%3D%229%22%20fill%3D%22%232e7d43%22%2F%3E%20%3Crect%20x%3D%2264%22%20y%3D%2233%22%20width%3D%22120%22%20height%3D%2212%22%20rx%3D%226%22%20fill%3D%22%2320351f%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%22460%22%20y%3D%2229%22%20width%3D%2270%22%20height%3D%2220%22%20rx%3D%2210%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22540%22%20y%3D%2229%22%20width%3D%2264%22%20height%3D%2220%22%20rx%3D%2210%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Crect%20x%3D%2232%22%20y%3D%2284%22%20width%3D%22270%22%20height%3D%22136%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%232e7d43%22%20stroke-width%3D%222%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22102%22%20width%3D%22130%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%2320351f%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22126%22%20width%3D%22210%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.45%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22144%22%20width%3D%22175%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22176%22%20width%3D%2284%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22144%22%20y%3D%22176%22%20width%3D%2276%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22336%22%20y%3D%2284%22%20width%3D%22272%22%20height%3D%22136%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22102%22%20width%3D%22142%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%2320351f%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22126%22%20width%3D%22218%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.45%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22144%22%20width%3D%22160%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22176%22%20width%3D%2296%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Crect%20x%3D%2232%22%20y%3D%22242%22%20width%3D%22576%22%20height%3D%22130%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22264%22%20width%3D%22160%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%232e7d43%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22290%22%20width%3D%22520%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.4%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22310%22%20width%3D%22460%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.3%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22330%22%20width%3D%22380%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.25%22%2F%3E%20%3C%2Fsvg%3E" alt="canvas-l2-layout.png">
        <span class="c12-zoom-tag" aria-hidden="true"><svg class="ic"><use href="#i-maximize"/></svg></span>
      </button>
      <button class="c12-img-thumb" type="button" data-lb-open data-lb-title="diff-regression-pass.png" data-lb-meta="640 × 400 · PNG · 128 KB" data-lb-src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20640%20400%22%3E%20%3Crect%20width%3D%22640%22%20height%3D%22400%22%20rx%3D%2218%22%20fill%3D%22%23eef5e8%22%2F%3E%20%3Crect%20x%3D%2224%22%20y%3D%2224%22%20width%3D%22592%22%20height%3D%22352%22%20rx%3D%2216%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%20stroke-width%3D%221.5%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%2244%22%20width%3D%22220%22%20height%3D%2216%22%20rx%3D%228%22%20fill%3D%22%2320351f%22%20opacity%3D%22.8%22%2F%3E%20%3Crect%20x%3D%22480%22%20y%3D%2240%22%20width%3D%2252%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22540%22%20y%3D%2240%22%20width%3D%2252%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23fbdbcf%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%2284%22%20width%3D%22552%22%20height%3D%2236%22%20rx%3D%228%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%2297%22%20width%3D%22280%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.6%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22132%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22147%22%20width%3D%22360%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%238c1d18%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22182%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23a7e79c%22%20opacity%3D%22.65%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22197%22%20width%3D%22420%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%2317532a%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22232%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23a7e79c%22%20opacity%3D%22.65%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22247%22%20width%3D%22340%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%2317532a%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22284%22%20width%3D%22552%22%20height%3D%2268%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22302%22%20width%3D%22240%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.5%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22324%22%20width%3D%22320%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3C%2Fsvg%3E" aria-label="展开 diff-regression-pass.png">
        <img src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20640%20400%22%3E%20%3Crect%20width%3D%22640%22%20height%3D%22400%22%20rx%3D%2218%22%20fill%3D%22%23eef5e8%22%2F%3E%20%3Crect%20x%3D%2224%22%20y%3D%2224%22%20width%3D%22592%22%20height%3D%22352%22%20rx%3D%2216%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%20stroke-width%3D%221.5%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%2244%22%20width%3D%22220%22%20height%3D%2216%22%20rx%3D%228%22%20fill%3D%22%2320351f%22%20opacity%3D%22.8%22%2F%3E%20%3Crect%20x%3D%22480%22%20y%3D%2240%22%20width%3D%2252%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22540%22%20y%3D%2240%22%20width%3D%2252%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23fbdbcf%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%2284%22%20width%3D%22552%22%20height%3D%2236%22%20rx%3D%228%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%2297%22%20width%3D%22280%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.6%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22132%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22147%22%20width%3D%22360%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%238c1d18%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22182%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23a7e79c%22%20opacity%3D%22.65%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22197%22%20width%3D%22420%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%2317532a%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22232%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23a7e79c%22%20opacity%3D%22.65%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22247%22%20width%3D%22340%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%2317532a%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22284%22%20width%3D%22552%22%20height%3D%2268%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22302%22%20width%3D%22240%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.5%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22324%22%20width%3D%22320%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3C%2Fsvg%3E" alt="diff-regression-pass.png">
        <span class="c12-zoom-tag" aria-hidden="true"><svg class="ic"><use href="#i-maximize"/></svg></span>
      </button>
      <div class="c12-img-fail" role="img" aria-label="old-wireframe.png 加载失败">
        <svg class="ic" aria-hidden="true"><use href="#i-shield-alert"/></svg>
        <span class="c12-img-fail-name" title="old-wireframe.png">old-wireframe.png</span>
      </div>
    </div>
    <div class="c12-u-files" aria-label="用户附加文件">
      <button class="c12-file-card" type="button" data-file-dl aria-label="下载 streamingMarkdown.ts">
        <span class="c12-file-ic" aria-hidden="true"><svg class="ic"><use href="#i-file"/></svg></span>
        <span class="c12-file-meta">
          <span class="c12-file-name" title="streamingMarkdown.ts">streamingMarkdown.ts</span>
          <span class="c12-file-size" data-file-size="14 KB">14 KB</span>
        </span>
        <span class="c12-file-dl" aria-hidden="true"><svg class="ic"><use href="#i-download"/></svg></span>
      </button>
      <button class="c12-file-card" type="button" data-file-dl aria-label="下载 parity-bundle-2026.zip">
        <span class="c12-file-ic" aria-hidden="true"><svg class="ic"><use href="#i-archive"/></svg></span>
        <span class="c12-file-meta">
          <span class="c12-file-name" title="parity-bundle-2026.zip">parity-bundle-2026.zip</span>
          <span class="c12-file-size" data-file-size="2.4 MB">2.4 MB</span>
        </span>
        <span class="c12-file-dl" aria-hidden="true"><svg class="ic"><use href="#i-download"/></svg></span>
      </button>
    </div>
    <div class="msg-user">这是我刚才截的两张基准图和打包日志，帮我对比一下分段渲染前后的帧耗时。</div>
  </div>

  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md">
        <p>已根据你上传的基准图与 <code>streamingMarkdown.ts</code> 生成前后对比图（点击下方图片可在全屏灯箱中放大检视）：</p>
        <button class="c12-md-img-btn" type="button" data-lb-open data-lb-title="streaming-markdown-benchmark.svg" data-lb-meta="720 × 340 · 工作区文件 · docs/bench/streaming-markdown-benchmark.svg" data-lb-src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20720%20340%22%3E%20%3Crect%20width%3D%22720%22%20height%3D%22340%22%20rx%3D%2216%22%20fill%3D%22%23eef5e8%22%2F%3E%20%3Crect%20x%3D%2220%22%20y%3D%2220%22%20width%3D%22330%22%20height%3D%22300%22%20rx%3D%2214%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%20stroke-width%3D%221.5%22%2F%3E%20%3Crect%20x%3D%22370%22%20y%3D%2220%22%20width%3D%22330%22%20height%3D%22300%22%20rx%3D%2214%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%232e7d43%22%20stroke-width%3D%222%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%2242%22%20width%3D%22128%22%20height%3D%2222%22%20rx%3D%2211%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Ctext%20x%3D%22104%22%20y%3D%2257%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%238a4a20%22%20text-anchor%3D%22middle%22%3EBefore%20%C2%B7%20%E5%85%A8%E9%87%8F%E9%87%8D%E6%B8%B2%E6%9F%93%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%2242%22%20width%3D%22144%22%20height%3D%2222%22%20rx%3D%2211%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Ctext%20x%3D%22462%22%20y%3D%2257%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%2317532a%22%20text-anchor%3D%22middle%22%3EAfter%20%C2%B7%20%E5%88%86%E6%AE%B5%E7%A8%B3%E5%AE%9A%E6%B8%B2%E6%9F%93%3C%2Ftext%3E%20%3Crect%20x%3D%2240%22%20y%3D%2284%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%22140%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.7%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%22196%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.7%22%2F%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22110%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%233e4d37%22%3Eblock%20%231%20repainted%20(14.2%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22166%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%238c1d18%22%3Eblock%20%232%20jitter%20(28.6%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22222%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%238c1d18%22%3Ecode%20AST%20re-tokenized%3C%2Ftext%3E%20%3Crect%20x%3D%2240%22%20y%3D%22258%22%20width%3D%22200%22%20height%3D%2234%22%20rx%3D%2210%22%20fill%3D%22%23e0ead8%22%2F%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22279%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22600%22%20fill%3D%22%233e4d37%22%3E%E5%B8%A7%E8%80%97%E6%97%B6%20P95%3A%2042.8%20ms%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%2284%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22390%22%20y%3D%22140%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22390%22%20y%3D%22196%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%20stroke%3D%22%232e7d43%22%20stroke-dasharray%3D%225%204%22%2F%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22110%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2317532a%22%3Esettled%20%231%20memoized%20(0.0%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22166%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2317532a%22%3Esettled%20%232%20memoized%20(0.0%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22222%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2320351f%22%3Epending%20tail%20only%20(2.1%20ms)%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%22258%22%20width%3D%22210%22%20height%3D%2234%22%20rx%3D%2210%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22279%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%2317532a%22%3E%E5%B8%A7%E8%80%97%E6%97%B6%20P95%3A%203.4%20ms%20(-92%25)%3C%2Ftext%3E%20%3C%2Fsvg%3E" aria-label="展开 streaming-markdown-benchmark.svg">
          <img src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20720%20340%22%3E%20%3Crect%20width%3D%22720%22%20height%3D%22340%22%20rx%3D%2216%22%20fill%3D%22%23eef5e8%22%2F%3E%20%3Crect%20x%3D%2220%22%20y%3D%2220%22%20width%3D%22330%22%20height%3D%22300%22%20rx%3D%2214%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%20stroke-width%3D%221.5%22%2F%3E%20%3Crect%20x%3D%22370%22%20y%3D%2220%22%20width%3D%22330%22%20height%3D%22300%22%20rx%3D%2214%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%232e7d43%22%20stroke-width%3D%222%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%2242%22%20width%3D%22128%22%20height%3D%2222%22%20rx%3D%2211%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Ctext%20x%3D%22104%22%20y%3D%2257%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%238a4a20%22%20text-anchor%3D%22middle%22%3EBefore%20%C2%B7%20%E5%85%A8%E9%87%8F%E9%87%8D%E6%B8%B2%E6%9F%93%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%2242%22%20width%3D%22144%22%20height%3D%2222%22%20rx%3D%2211%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Ctext%20x%3D%22462%22%20y%3D%2257%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%2317532a%22%20text-anchor%3D%22middle%22%3EAfter%20%C2%B7%20%E5%88%86%E6%AE%B5%E7%A8%B3%E5%AE%9A%E6%B8%B2%E6%9F%93%3C%2Ftext%3E%20%3Crect%20x%3D%2240%22%20y%3D%2284%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%22140%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.7%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%22196%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.7%22%2F%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22110%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%233e4d37%22%3Eblock%20%231%20repainted%20(14.2%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22166%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%238c1d18%22%3Eblock%20%232%20jitter%20(28.6%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22222%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%238c1d18%22%3Ecode%20AST%20re-tokenized%3C%2Ftext%3E%20%3Crect%20x%3D%2240%22%20y%3D%22258%22%20width%3D%22200%22%20height%3D%2234%22%20rx%3D%2210%22%20fill%3D%22%23e0ead8%22%2F%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22279%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22600%22%20fill%3D%22%233e4d37%22%3E%E5%B8%A7%E8%80%97%E6%97%B6%20P95%3A%2042.8%20ms%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%2284%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22390%22%20y%3D%22140%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22390%22%20y%3D%22196%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%20stroke%3D%22%232e7d43%22%20stroke-dasharray%3D%225%204%22%2F%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22110%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2317532a%22%3Esettled%20%231%20memoized%20(0.0%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22166%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2317532a%22%3Esettled%20%232%20memoized%20(0.0%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22222%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2320351f%22%3Epending%20tail%20only%20(2.1%20ms)%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%22258%22%20width%3D%22210%22%20height%3D%2234%22%20rx%3D%2210%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22279%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%2317532a%22%3E%E5%B8%A7%E8%80%97%E6%97%B6%20P95%3A%203.4%20ms%20(-92%25)%3C%2Ftext%3E%20%3C%2Fsvg%3E" alt="流式 Markdown 分段渲染前后帧耗时对比">
          <span class="c12-md-img-cap">
            <span>流式 Markdown 分段渲染前后帧耗时对比（点击放大）</span>
            <svg class="ic" aria-hidden="true"><use href="#i-maximize"/></svg>
          </span>
        </button>
        <p>另外检测到 Markdown 中引用的旧路径已失效，锚点 <code>MarkdownImage</code> 会降级为内联失败胶囊而非裂图：</p>
        <span class="c12-md-img-err" title="docs/screenshots/legacy-v1-missing.png">
          <svg class="ic" aria-hidden="true"><use href="#i-shield-alert"/></svg>
          <span>docs/screenshots/legacy-v1-missing.png</span>
        </span>
      </div>
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 C12_ATT 对应子树，原样手抄 ——
const DRAFT_C12_ATT_HTML = `
<div class="sup sup-c12-att" id="c12AttGroup">
  <div class="c12-att-tray" aria-label="已附加 4 个文件">
    <div class="c12-comp-img c12-att-item" data-att-item>
      <button class="c12-comp-thumb" type="button" data-lb-open data-lb-title="canvas-l2-layout.png" data-lb-meta="待发送图片 · 640 × 400 · 184 KB" data-lb-src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20640%20400%22%3E%20%3Cdefs%3E%20%3ClinearGradient%20id%3D%22bg1%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23e8f0e0%22%2F%3E%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23d4e3c5%22%2F%3E%20%3C%2FlinearGradient%3E%20%3C%2Fdefs%3E%20%3Crect%20width%3D%22640%22%20height%3D%22400%22%20rx%3D%2218%22%20fill%3D%22url(%23bg1)%22%2F%3E%20%3Crect%20x%3D%2220%22%20y%3D%2218%22%20width%3D%22600%22%20height%3D%2242%22%20rx%3D%2221%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Ccircle%20cx%3D%2244%22%20cy%3D%2239%22%20r%3D%229%22%20fill%3D%22%232e7d43%22%2F%3E%20%3Crect%20x%3D%2264%22%20y%3D%2233%22%20width%3D%22120%22%20height%3D%2212%22%20rx%3D%226%22%20fill%3D%22%2320351f%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%22460%22%20y%3D%2229%22%20width%3D%2270%22%20height%3D%2220%22%20rx%3D%2210%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22540%22%20y%3D%2229%22%20width%3D%2264%22%20height%3D%2220%22%20rx%3D%2210%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Crect%20x%3D%2232%22%20y%3D%2284%22%20width%3D%22270%22%20height%3D%22136%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%232e7d43%22%20stroke-width%3D%222%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22102%22%20width%3D%22130%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%2320351f%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22126%22%20width%3D%22210%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.45%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22144%22%20width%3D%22175%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22176%22%20width%3D%2284%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22144%22%20y%3D%22176%22%20width%3D%2276%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22336%22%20y%3D%2284%22%20width%3D%22272%22%20height%3D%22136%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22102%22%20width%3D%22142%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%2320351f%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22126%22%20width%3D%22218%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.45%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22144%22%20width%3D%22160%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22176%22%20width%3D%2296%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Crect%20x%3D%2232%22%20y%3D%22242%22%20width%3D%22576%22%20height%3D%22130%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22264%22%20width%3D%22160%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%232e7d43%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22290%22%20width%3D%22520%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.4%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22310%22%20width%3D%22460%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.3%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22330%22%20width%3D%22380%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.25%22%2F%3E%20%3C%2Fsvg%3E" aria-label="展开 canvas-l2-layout.png">
        <img src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20640%20400%22%3E%20%3Cdefs%3E%20%3ClinearGradient%20id%3D%22bg1%22%20x1%3D%220%22%20y1%3D%220%22%20x2%3D%221%22%20y2%3D%221%22%3E%20%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23e8f0e0%22%2F%3E%20%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23d4e3c5%22%2F%3E%20%3C%2FlinearGradient%3E%20%3C%2Fdefs%3E%20%3Crect%20width%3D%22640%22%20height%3D%22400%22%20rx%3D%2218%22%20fill%3D%22url(%23bg1)%22%2F%3E%20%3Crect%20x%3D%2220%22%20y%3D%2218%22%20width%3D%22600%22%20height%3D%2242%22%20rx%3D%2221%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Ccircle%20cx%3D%2244%22%20cy%3D%2239%22%20r%3D%229%22%20fill%3D%22%232e7d43%22%2F%3E%20%3Crect%20x%3D%2264%22%20y%3D%2233%22%20width%3D%22120%22%20height%3D%2212%22%20rx%3D%226%22%20fill%3D%22%2320351f%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%22460%22%20y%3D%2229%22%20width%3D%2270%22%20height%3D%2220%22%20rx%3D%2210%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22540%22%20y%3D%2229%22%20width%3D%2264%22%20height%3D%2220%22%20rx%3D%2210%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Crect%20x%3D%2232%22%20y%3D%2284%22%20width%3D%22270%22%20height%3D%22136%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%232e7d43%22%20stroke-width%3D%222%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22102%22%20width%3D%22130%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%2320351f%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22126%22%20width%3D%22210%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.45%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22144%22%20width%3D%22175%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3Crect%20x%3D%2250%22%20y%3D%22176%22%20width%3D%2284%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22144%22%20y%3D%22176%22%20width%3D%2276%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22336%22%20y%3D%2284%22%20width%3D%22272%22%20height%3D%22136%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22102%22%20width%3D%22142%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%2320351f%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22126%22%20width%3D%22218%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.45%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22144%22%20width%3D%22160%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3Crect%20x%3D%22354%22%20y%3D%22176%22%20width%3D%2296%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Crect%20x%3D%2232%22%20y%3D%22242%22%20width%3D%22576%22%20height%3D%22130%22%20rx%3D%2218%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22264%22%20width%3D%22160%22%20height%3D%2214%22%20rx%3D%227%22%20fill%3D%22%232e7d43%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22290%22%20width%3D%22520%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.4%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22310%22%20width%3D%22460%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.3%22%2F%3E%20%3Crect%20x%3D%2254%22%20y%3D%22330%22%20width%3D%22380%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.25%22%2F%3E%20%3C%2Fsvg%3E" alt="canvas-l2-layout.png">
      </button>
      <button class="c12-att-rm" type="button" data-att-rm title="移除 canvas-l2-layout.png" aria-label="移除 canvas-l2-layout.png"><svg class="ic"><use href="#i-close"/></svg></button>
    </div>
    <div class="c12-comp-img has-err c12-att-item" data-att-item>
      <button class="c12-comp-thumb" type="button" data-lb-open data-lb-title="raw-capture-4k.png" data-lb-meta="校验失败 · 超出单图大小上限" data-lb-src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20640%20400%22%3E%20%3Crect%20width%3D%22640%22%20height%3D%22400%22%20rx%3D%2218%22%20fill%3D%22%23eef5e8%22%2F%3E%20%3Crect%20x%3D%2224%22%20y%3D%2224%22%20width%3D%22592%22%20height%3D%22352%22%20rx%3D%2216%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%20stroke-width%3D%221.5%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%2244%22%20width%3D%22220%22%20height%3D%2216%22%20rx%3D%228%22%20fill%3D%22%2320351f%22%20opacity%3D%22.8%22%2F%3E%20%3Crect%20x%3D%22480%22%20y%3D%2240%22%20width%3D%2252%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22540%22%20y%3D%2240%22%20width%3D%2252%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23fbdbcf%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%2284%22%20width%3D%22552%22%20height%3D%2236%22%20rx%3D%228%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%2297%22%20width%3D%22280%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.6%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22132%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22147%22%20width%3D%22360%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%238c1d18%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22182%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23a7e79c%22%20opacity%3D%22.65%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22197%22%20width%3D%22420%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%2317532a%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22232%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23a7e79c%22%20opacity%3D%22.65%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22247%22%20width%3D%22340%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%2317532a%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22284%22%20width%3D%22552%22%20height%3D%2268%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22302%22%20width%3D%22240%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.5%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22324%22%20width%3D%22320%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3C%2Fsvg%3E" aria-label="展开 raw-capture-4k.png">
        <img src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20640%20400%22%3E%20%3Crect%20width%3D%22640%22%20height%3D%22400%22%20rx%3D%2218%22%20fill%3D%22%23eef5e8%22%2F%3E%20%3Crect%20x%3D%2224%22%20y%3D%2224%22%20width%3D%22592%22%20height%3D%22352%22%20rx%3D%2216%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%20stroke-width%3D%221.5%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%2244%22%20width%3D%22220%22%20height%3D%2216%22%20rx%3D%228%22%20fill%3D%22%2320351f%22%20opacity%3D%22.8%22%2F%3E%20%3Crect%20x%3D%22480%22%20y%3D%2240%22%20width%3D%2252%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Crect%20x%3D%22540%22%20y%3D%2240%22%20width%3D%2252%22%20height%3D%2224%22%20rx%3D%2212%22%20fill%3D%22%23fbdbcf%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%2284%22%20width%3D%22552%22%20height%3D%2236%22%20rx%3D%228%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%2297%22%20width%3D%22280%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.6%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22132%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22147%22%20width%3D%22360%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%238c1d18%22%20opacity%3D%22.75%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22182%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23a7e79c%22%20opacity%3D%22.65%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22197%22%20width%3D%22420%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%2317532a%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22232%22%20width%3D%22552%22%20height%3D%2240%22%20rx%3D%228%22%20fill%3D%22%23a7e79c%22%20opacity%3D%22.65%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22247%22%20width%3D%22340%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%2317532a%22%20opacity%3D%22.82%22%2F%3E%20%3Crect%20x%3D%2244%22%20y%3D%22284%22%20width%3D%22552%22%20height%3D%2268%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22302%22%20width%3D%22240%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.5%22%2F%3E%20%3Crect%20x%3D%2262%22%20y%3D%22324%22%20width%3D%22320%22%20height%3D%2210%22%20rx%3D%225%22%20fill%3D%22%233e4d37%22%20opacity%3D%22.35%22%2F%3E%20%3C%2Fsvg%3E" alt="raw-capture-4k.png">
      </button>
      <div class="c12-comp-errbar"><svg class="ic" aria-hidden="true"><use href="#i-shield-alert"/></svg><span>超限</span></div>
      <button class="c12-att-rm" type="button" data-att-rm title="移除 raw-capture-4k.png" aria-label="移除 raw-capture-4k.png"><svg class="ic"><use href="#i-close"/></svg></button>
    </div>
    <div class="c12-comp-file c12-att-item" data-att-item>
      <span class="c12-file-ic" aria-hidden="true"><svg class="ic"><use href="#i-file"/></svg></span>
      <div class="c12-file-meta">
        <span class="c12-file-name" title="trace-2026-12-02.json">trace-2026-12-02.json</span>
        <span class="c12-file-size">42 KB</span>
      </div>
      <button class="c12-comp-file-rm" type="button" data-att-rm title="移除 trace-2026-12-02.json" aria-label="移除 trace-2026-12-02.json"><svg class="ic"><use href="#i-close"/></svg></button>
    </div>
    <div class="c12-comp-file c12-att-item" data-att-item>
      <span class="c12-file-ic" aria-hidden="true"><svg class="ic"><use href="#i-archive"/></svg></span>
      <div class="c12-file-meta">
        <span class="c12-file-name" title="m3x-parity-snapshots.zip">m3x-parity-snapshots.zip</span>
        <span class="c12-file-size">1.4 MB</span>
      </div>
      <button class="c12-comp-file-rm" type="button" data-att-rm title="移除 m3x-parity-snapshots.zip" aria-label="移除 m3x-parity-snapshots.zip"><svg class="ic"><use href="#i-close"/></svg></button>
    </div>
  </div>
  <button class="btn btn-outlined sm c12-att-reset" id="c12AttReset" type="button">恢复演示附件</button>
</div>
`;

// —— sup-01 迁入段 C12_LB 对应子树，原样手抄 ——
const DRAFT_C12_LB_HTML = `
<div class="sup dialog-layer lb-layer sup-c12-lb" id="c12Lightbox" role="dialog" aria-modal="true" aria-label="图片预览灯箱">
  <div class="lb-scrim" id="c12LbScrim"></div>
  <div class="lb-shell">
    <div class="lb-bar">
      <div class="lb-info">
        <div class="lb-title" id="c12LbTitle">streaming-markdown-benchmark.svg</div>
        <div class="lb-sub" id="c12LbMeta">720 × 340 · 工作区文件 · 点击遮罩或按 Esc 关闭</div>
      </div>
      <div class="lb-act">
        <button class="lb-btn" id="c12LbDownload" type="button" title="下载原图" aria-label="下载原图"><svg class="ic"><use href="#i-download"/></svg></button>
        <button class="lb-btn" id="c12LbClose" type="button" title="关闭图片预览" aria-label="关闭图片预览"><svg class="ic"><use href="#i-close"/></svg></button>
      </div>
    </div>
    <div class="lb-stage" id="c12LbStage">
      <img class="lb-img" id="c12LbImg" src="data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20720%20340%22%3E%20%3Crect%20width%3D%22720%22%20height%3D%22340%22%20rx%3D%2216%22%20fill%3D%22%23eef5e8%22%2F%3E%20%3Crect%20x%3D%2220%22%20y%3D%2220%22%20width%3D%22330%22%20height%3D%22300%22%20rx%3D%2214%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%23ccdac0%22%20stroke-width%3D%221.5%22%2F%3E%20%3Crect%20x%3D%22370%22%20y%3D%2220%22%20width%3D%22330%22%20height%3D%22300%22%20rx%3D%2214%22%20fill%3D%22%23f4f9ef%22%20stroke%3D%22%232e7d43%22%20stroke-width%3D%222%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%2242%22%20width%3D%22128%22%20height%3D%2222%22%20rx%3D%2211%22%20fill%3D%22%23fadfd0%22%2F%3E%20%3Ctext%20x%3D%22104%22%20y%3D%2257%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%238a4a20%22%20text-anchor%3D%22middle%22%3EBefore%20%C2%B7%20%E5%85%A8%E9%87%8F%E9%87%8D%E6%B8%B2%E6%9F%93%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%2242%22%20width%3D%22144%22%20height%3D%2222%22%20rx%3D%2211%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Ctext%20x%3D%22462%22%20y%3D%2257%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%2317532a%22%20text-anchor%3D%22middle%22%3EAfter%20%C2%B7%20%E5%88%86%E6%AE%B5%E7%A8%B3%E5%AE%9A%E6%B8%B2%E6%9F%93%3C%2Ftext%3E%20%3Crect%20x%3D%2240%22%20y%3D%2284%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%22140%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.7%22%2F%3E%20%3Crect%20x%3D%2240%22%20y%3D%22196%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23fbdbcf%22%20opacity%3D%22.7%22%2F%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22110%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%233e4d37%22%3Eblock%20%231%20repainted%20(14.2%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22166%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%238c1d18%22%3Eblock%20%232%20jitter%20(28.6%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22222%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%238c1d18%22%3Ecode%20AST%20re-tokenized%3C%2Ftext%3E%20%3Crect%20x%3D%2240%22%20y%3D%22258%22%20width%3D%22200%22%20height%3D%2234%22%20rx%3D%2210%22%20fill%3D%22%23e0ead8%22%2F%3E%20%3Ctext%20x%3D%2256%22%20y%3D%22279%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22600%22%20fill%3D%22%233e4d37%22%3E%E5%B8%A7%E8%80%97%E6%97%B6%20P95%3A%2042.8%20ms%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%2284%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22390%22%20y%3D%22140%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e2efc0%22%2F%3E%20%3Crect%20x%3D%22390%22%20y%3D%22196%22%20width%3D%22286%22%20height%3D%2244%22%20rx%3D%2210%22%20fill%3D%22%23e8f0e0%22%20stroke%3D%22%232e7d43%22%20stroke-dasharray%3D%225%204%22%2F%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22110%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2317532a%22%3Esettled%20%231%20memoized%20(0.0%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22166%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2317532a%22%3Esettled%20%232%20memoized%20(0.0%20ms)%3C%2Ftext%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22222%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%2320351f%22%3Epending%20tail%20only%20(2.1%20ms)%3C%2Ftext%3E%20%3Crect%20x%3D%22390%22%20y%3D%22258%22%20width%3D%22210%22%20height%3D%2234%22%20rx%3D%2210%22%20fill%3D%22%23a7e79c%22%2F%3E%20%3Ctext%20x%3D%22406%22%20y%3D%22279%22%20font-family%3D%22system-ui%2Csans-serif%22%20font-size%3D%2212%22%20font-weight%3D%22700%22%20fill%3D%22%2317532a%22%3E%E5%B8%A7%E8%80%97%E6%97%B6%20P95%3A%203.4%20ms%20(-92%25)%3C%2Ftext%3E%20%3C%2Fsvg%3E" alt="streaming-markdown-benchmark.svg">
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 C13_MERMAID 对应子树，原样手抄 ——
const DRAFT_C13_MERMAID_HTML = `
          <div class="sup sup-c13-mermaid">
            <div class="msg-user">画一张 Mermaid 流程图说明 StreamingMarkdown 的分段管线，顺便确认一下未闭合时的回退表现。</div>
            <div class="msg-ai" style="--na:var(--a1)">
              <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
              <div class="ai-body">
                <div class="md">
                  <p>下面是 <code>StreamingMarkdown</code> 的渲染管线图（渲染完成态由动态 <code>mermaid</code> 库输出 SVG，本草案以全令牌静态 SVG 呈现在四主题下的最终排版效果）：</p>
                  <div class="md-mermaid-card" id="c13MermaidCard">
                    <div class="md-mermaid-head">
                      <span class="md-mermaid-lbl"><svg class="ic" aria-hidden="true"><use href="#i-tree"/></svg>Mermaid · 流程图</span>
                      <button class="md-mermaid-toggle" type="button" id="c13MermaidToggle" aria-pressed="false">查看源码</button>
                    </div>
                    <div class="md-mermaid-canvas">
                      <svg class="md-mermaid-svg" viewBox="0 0 640 166" role="img" aria-label="StreamingMarkdown 分段渲染流程图">
                        <path d="M126 83 L166 83" fill="none" stroke="var(--outline)" stroke-width="2"/>
                        <polygon points="166,83 158,78 158,88" fill="var(--outline)"/>
                        <path d="M294 70 C320 70, 322 44, 352 44" fill="none" stroke="var(--primary)" stroke-width="2"/>
                        <polygon points="352,44 344,39 344,49" fill="var(--primary)"/>
                        <path d="M294 96 C320 96, 322 122, 352 122" fill="none" stroke="var(--secondary)" stroke-width="2" stroke-dasharray="5 3"/>
                        <polygon points="352,122 344,117 344,127" fill="var(--secondary)"/>
                        <path d="M490 44 C512 44, 514 70, 532 76" fill="none" stroke="var(--outline)" stroke-width="2"/>
                        <path d="M490 122 C512 122, 514 96, 532 90" fill="none" stroke="var(--outline)" stroke-width="2"/>
                        <polygon points="534,83 526,78 526,88" fill="var(--outline)"/>
                        <rect x="8" y="57" width="118" height="52" rx="12" fill="var(--surf-cont)" stroke="var(--outline-var)" stroke-width="1.5"/>
                        <text x="67" y="79" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--on-surface)">SSE Chunk</text>
                        <text x="67" y="97" text-anchor="middle" font-size="12" fill="var(--on-surface-var)">流式增量文本</text>
                        <rect x="168" y="57" width="126" height="52" rx="12" fill="var(--prim-cont)" stroke="var(--primary)" stroke-width="1.5"/>
                        <text x="231" y="79" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--on-prim-cont)">Segmenter</text>
                        <text x="231" y="97" text-anchor="middle" font-size="12" fill="var(--on-prim-cont)">块级边界切分</text>
                        <rect x="354" y="18" width="136" height="52" rx="12" fill="var(--tert-cont)" stroke="var(--tertiary)" stroke-width="1.5"/>
                        <text x="422" y="40" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--on-tert-cont)">Settled 段</text>
                        <text x="422" y="58" text-anchor="middle" font-size="12" fill="var(--on-tert-cont)">memo 冻结不重排</text>
                        <rect x="354" y="96" width="136" height="52" rx="12" fill="var(--sec-cont)" stroke="var(--secondary)" stroke-width="1.5"/>
                        <text x="422" y="118" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--on-sec-cont)">Pending 尾段</text>
                        <text x="422" y="136" text-anchor="middle" font-size="12" fill="var(--on-sec-cont)">增量轻量重绘</text>
                        <rect x="536" y="57" width="96" height="52" rx="12" fill="var(--surf-high)" stroke="var(--outline)" stroke-width="1.5"/>
                        <text x="584" y="79" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--on-surface)">转录视图</text>
                        <text x="584" y="97" text-anchor="middle" font-size="12" fill="var(--on-surface-var)">0 抖动输出</text>
                      </svg>
                    </div>
                    <pre class="md-mermaid-src">flowchart LR
A[SSE Chunk] --&gt; B[Segmenter]
B --&gt;|已闭合块| C[Settled 段]
B -.-&gt;|流式尾段| D[Pending 尾段]
C --&gt; E[转录视图]
D --&gt; E</pre>
                  </div>
                  <p>当 Mermaid 代码块仍在流式输出中或语法尚未闭合时，锚点 <code>MermaidDiagram</code> 静默回退为原始源码块，避免闪烁报错框：</p>
                  <div class="md-mermaid-fallback">
                    <div class="md-mermaid-fallback-head">
                      <span>Mermaid · 加载中 / 源码回退态</span>
                      <span class="mono">raw</span>
                    </div>
                    <pre>sequenceDiagram
participant UI as ChatPane
participant WS as WebSocket
UI-&gt;&gt;WS: sendMessage(prompt)
WS--&gt;&gt;UI: stream_delta(chunk)...</pre>
                  </div>
                </div>
              </div>
            </div>
          </div>
`;

// —— sup-01 迁入段 C13_KATEX 对应子树，原样手抄 ——
const DRAFT_C13_KATEX_HTML = `
<div class="sup sup-c13-katex">
  <div class="msg-user">写一下缩放点积注意力的公式和复杂度，确认行内与块级 KaTeX 在窄屏下不会撑破气泡。</div>
  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md">
        <p>在标准多头注意力中，内积结果需要乘以缩放因子 <span class="km-inline"><span class="km-frac"><span class="km-num">1</span><span class="km-den"><span class="km-sqrt">√<span class="km-rad"><span class="km-var">d</span><span class="km-sub">k</span></span></span></span></span></span> 以避免梯度进入饱和区；对于序列长度 <span class="km-inline"><span class="km-var">n</span></span> 与隐藏维度 <span class="km-inline"><span class="km-var">d</span></span>，单层计算复杂度为 <span class="km-inline"><span class="km-var">O</span>(<span class="km-var">n</span><span class="km-sup">2</span><span class="km-var">d</span> <span class="km-op">+</span> <span class="km-var">n</span><span class="km-var">d</span><span class="km-sup">2</span>)</span>。</p>
        <div class="md-math-block" role="math" aria-label="Attention(Q, K, V) = softmax(Q K^T / sqrt(d_k)) V">
          <div class="md-math-eq">
            <span class="km-fn">Attention</span>(<span class="km-var">Q</span>, <span class="km-var">K</span>, <span class="km-var">V</span>)
            <span class="km-op">=</span>
            <span class="km-fn">softmax</span>
            <span class="km-paren">(</span>
            <span class="km-frac">
              <span class="km-num"><span class="km-var">Q</span><span class="km-var">K</span><span class="km-sup">T</span></span>
              <span class="km-den"><span class="km-sqrt">√<span class="km-rad"><span class="km-var">d</span><span class="km-sub">k</span></span></span></span>
            </span>
            <span class="km-paren">)</span>
            <span class="km-var">V</span>
          </div>
        </div>
        <p>较长的跨步长平滑目标公式在 412px 紧凑画布下由 <code>.md-math-block</code> 容器内部横向滚动承接，不产生外层溢出：</p>
        <div class="md-math-block" role="math" aria-label="L(theta) = (1 / N) sum_{i=1}^N [ -log p_theta(y_i | x_i) + lambda ||theta||_2^2 ]">
          <div class="md-math-eq">
            <span class="km-var">L</span>(<span class="km-var">θ</span>)
            <span class="km-op">=</span>
            <span class="km-frac"><span class="km-num">1</span><span class="km-den"><span class="km-var">N</span></span></span>
            <span class="km-sum-wrap">
              <span class="km-sum-lim">N</span>
              <span class="km-sum-sym">∑</span>
              <span class="km-sum-lim">i=1</span>
            </span>
            <span>[</span>
            <span class="km-op">−</span>
            <span class="km-fn">log</span>
            <span><span class="km-var">p</span><span class="km-sub">θ</span>(<span class="km-var">y</span><span class="km-sub">i</span> | <span class="km-var">x</span><span class="km-sub">i</span>)</span>
            <span class="km-op">+</span>
            <span><span class="km-var">λ</span> ‖<span class="km-var">θ</span>‖<span class="km-sub">2</span><span class="km-sup">2</span></span>
            <span>]</span>
          </div>
          <div class="md-math-note">注：锚点仅对 <code>$$...$$</code>、<code>\\[...\\]</code>、<code>\\(...\\)</code> 启用 <code>remark-math + rehype-katex</code>（关闭单 <code>$</code> 避免误伤货币金额）。</div>
        </div>
      </div>
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 C13_TABLE 对应子树，原样手抄 ——
const DRAFT_C13_TABLE_HTML = `
<div class="sup sup-c13-table">
  <div class="msg-user">把当前常用模型规格和第 5 期发布门禁整理成 Markdown 表格给我核对。</div>
  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md">
        <p>以下是标准 4 列规格表（表头填充 <code>--surf-cont</code>，数值列等宽右对齐，行内 <code>code</code> 保底 12px）：</p>
        <div class="md-table-wrap">
          <table class="md-table">
            <thead>
              <tr>
                <th>模型标识</th>
                <th class="num">上下文</th>
                <th>推理力度</th>
                <th>推荐场景</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code>claude-sonnet-4-5</code></td>
                <td class="num">200k</td>
                <td><span class="md-table-tag">高 / 中 / 低</span></td>
                <td>日常开发、重构与设计对账</td>
              </tr>
              <tr>
                <td><code>claude-opus-4-1</code></td>
                <td class="num">200k</td>
                <td><span class="md-table-tag">高 / 中</span></td>
                <td>跨模块架构分析与复杂排错</td>
              </tr>
              <tr>
                <td><code>gpt-5-codex</code></td>
                <td class="num">400k</td>
                <td><span class="md-table-tag sec">xhigh 可选</span></td>
                <td>批量单测修复与静默脚本执行</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>下方为 6 列宽对比表，用于检验 412px 紧凑视口下 <code>.md-table-wrap</code> 横向滚动不撑破转录列：</p>
        <div class="md-table-wrap">
          <table class="md-table wide">
            <thead>
              <tr>
                <th>门禁项</th>
                <th>命令</th>
                <th class="num">阈值</th>
                <th>覆盖档位</th>
                <th>状态</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>视觉像素对账</td>
                <td><code>npm run parity -- --workers=2</code></td>
                <td class="num">≤ 0.1%</td>
                <td>1280 / 760 / 412</td>
                <td><span class="md-table-tag">必过</span></td>
                <td>与 SSOT / 补稿件逐状态比对</td>
              </tr>
              <tr>
                <td>W5 几何审计</td>
                <td><code>npm run geometry</code></td>
                <td class="num">0 项</td>
                <td>zh-CN / en</td>
                <td><span class="md-table-tag">必过</span></td>
                <td>溢出、重叠、小字号、compact 44px 触控</td>
              </tr>
              <tr>
                <td>动效定格帧</td>
                <td><code>playwright zoom-frames</code></td>
                <td class="num">20 帧</td>
                <td>L2 ↔ L1 ↔ L0</td>
                <td><span class="md-table-tag sec">转正</span></td>
                <td>4 序列 × 5 关键相位像素一致</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 C14_MENTION 对应子树，原样手抄 ——
const DRAFT_C14_MENTION_HTML = `
<div class="sup menu up open c14-menu sup-c14-mention" id="c14MentionMenu" role="listbox" aria-label="提及工作区文件">
  <div class="c14-mhead">
    <span class="menu-label">提及工作区文件 · 匹配 5 项</span>
    <span class="c14-keys"><span class="kbd">↑↓</span><span class="kbd">Enter</span><span class="kbd">Esc</span></span>
  </div>
  <button class="mi" type="button" role="option" aria-selected="false" data-mention-path="src/modules/chat/transcript/Markdown.tsx">
    <svg class="ic"><use href="#i-file"/></svg>
    <span class="mi-t">Markdown.tsx<span class="mi-sub mono">src/modules/chat/transcript/Markdown.tsx</span></span>
    <svg class="ic ck"><use href="#i-check"/></svg>
  </button>
  <button class="mi sel" type="button" role="option" aria-selected="true" data-mention-path="src/modules/chat/transcript/MarkdownImage.tsx">
    <svg class="ic"><use href="#i-file"/></svg>
    <span class="mi-t">MarkdownImage.tsx<span class="mi-sub mono">src/modules/chat/transcript/MarkdownImage.tsx</span></span>
    <svg class="ic ck"><use href="#i-check"/></svg>
  </button>
  <button class="mi" type="button" role="option" aria-selected="false" data-mention-path="src/modules/chat/transcript/StreamingMarkdown.tsx">
    <svg class="ic"><use href="#i-file"/></svg>
    <span class="mi-t">StreamingMarkdown.tsx<span class="mi-sub mono">src/modules/chat/transcript/StreamingMarkdown.tsx</span></span>
    <svg class="ic ck"><use href="#i-check"/></svg>
  </button>
  <button class="mi" type="button" role="option" aria-selected="false" data-mention-path="src/modules/chat/utils/streamingMarkdown.ts">
    <svg class="ic"><use href="#i-file"/></svg>
    <span class="mi-t">streamingMarkdown.ts<span class="mi-sub mono">src/modules/chat/utils/streamingMarkdown.ts</span></span>
    <svg class="ic ck"><use href="#i-check"/></svg>
  </button>
  <button class="mi" type="button" role="option" aria-selected="false" data-mention-path="src/modules/chat/tests/markdownImage.test.tsx">
    <svg class="ic"><use href="#i-file"/></svg>
    <span class="mi-t">markdownImage.test.tsx<span class="mi-sub mono">src/modules/chat/tests/markdownImage.test.tsx</span></span>
    <svg class="ic ck"><use href="#i-check"/></svg>
  </button>
</div>
`;

// —— sup-01 迁入段 C14_HISTORY 对应子树，原样手抄 ——
const DRAFT_C14_HISTORY_HTML = `
<div class="sup menu up open c14-menu sup-c14-history" id="c14HistoryMenu" role="listbox" aria-label="输入历史">
  <div class="c14-mhead">
    <span class="menu-label">本会话输入历史 · 最近 4 条</span>
    <span class="c14-keys"><span class="kbd">↑</span><span class="kbd">↓</span></span>
  </div>
  <button class="mi" type="button" role="option" aria-selected="false" data-hist-idx="1/4" data-hist-text="跑一遍 npm run geometry 核查 412px 紧凑档有没有 tinyTargets">
    <svg class="ic"><use href="#i-history"/></svg>
    <span class="mi-t">跑一遍 npm run geometry 核查 412px 紧凑档有没有 tinyTargets<span class="mi-sub">第 1 / 4 条 · 1 分钟前</span></span>
    <svg class="ic ck"><use href="#i-check"/></svg>
  </button>
  <button class="mi sel" type="button" role="option" aria-selected="true" data-hist-idx="2/4" data-hist-text="帮我对比 Transcript.tsx 与 MarkdownImage.tsx 的灯箱关闭焦点逻辑">
    <svg class="ic"><use href="#i-history"/></svg>
    <span class="mi-t">帮我对比 Transcript.tsx 与 MarkdownImage.tsx 的灯箱关闭焦点逻辑<span class="mi-sub">第 2 / 4 条 · 当前回溯</span></span>
    <svg class="ic ck"><use href="#i-check"/></svg>
  </button>
  <button class="mi" type="button" role="option" aria-selected="false" data-hist-idx="3/4" data-hist-text="整理 C12–C16 四项补稿草案的逻辑锚点差异与待拍板清单">
    <svg class="ic"><use href="#i-history"/></svg>
    <span class="mi-t">整理 C12–C16 四项补稿草案的逻辑锚点差异与待拍板清单<span class="mi-sub">第 3 / 4 条 · 8 分钟前</span></span>
    <svg class="ic ck"><use href="#i-check"/></svg>
  </button>
  <button class="mi" type="button" role="option" aria-selected="false" data-hist-idx="4/4" data-hist-text="把四主题下 lime 的按钮对比度再核一遍，确保全部 ≥ 4.5:1">
    <svg class="ic"><use href="#i-history"/></svg>
    <span class="mi-t">把四主题下 lime 的按钮对比度再核一遍，确保全部 ≥ 4.5:1<span class="mi-sub">第 4 / 4 条 · 15 分钟前</span></span>
    <svg class="ic ck"><use href="#i-check"/></svg>
  </button>
  <div class="c14-mfoot">
    <span>空输入框按 ↑ 回溯上一条，按 ↓ 前进并恢复草稿</span>
  </div>
</div>
`;

// —— sup-01 迁入段 C14_MIRROR 对应子树，原样手抄 ——
const DRAFT_C14_MIRROR_HTML = `
<div class="sup c14-mirror sup-c14-mirror" id="c14Mirror">请对比 <span class="c14-hl">src/m3x/chat/Transcript.tsx</span> 与 <span class="c14-at" id="c14MirrorQuery">@mark</span></div>
`;

// —— sup-01 迁入段 C14_HISTBOX 对应子树，原样手抄 ——
const DRAFT_C14_HISTBOX_HTML = `
<div class="sup c14-hist-box sup-c14-hist-box" id="c14HistBox">
  <span class="c14-hist-val" id="c14HistVal">帮我对比 Transcript.tsx 与 MarkdownImage.tsx 的灯箱关闭焦点逻辑</span>
  <span class="c14-hist-badge" id="c14HistBadge">历史 2/4</span>
</div>
`;

// —— sup-01 迁入段 C16_LOADALL 对应子树，原样手抄 ——
const DRAFT_C16_LOADALL_HTML = `
<div class="sup c16-loadall-bar sup-c16-loadall" role="region" aria-label="加载全部消息浮层">
  <button class="c16-loadall-pill" id="c16LoadAllBtn" type="button" data-c16-phase="idle">
    <svg class="ic ic-def"><use href="#i-pull"/></svg>
    <svg class="ic ic-spin spin"><use href="#i-loader"/></svg>
    <svg class="ic ic-ok"><use href="#i-check"/></svg>
    <span id="c16LoadAllTxt">加载全部消息 (148)</span>
  </button>
</div>
`;

// —— sup-01 迁入段 C16_LOADALL_DONE 对应子树，原样手抄 ——
const DRAFT_C16_LOADALL_DONE_HTML = `
<div class="sup c16-loadall-bar sup-c16-loadall-done" role="status" aria-live="polite">
  <button class="c16-loadall-pill done" id="c16LoadDoneBtn" type="button" title="点击切换加载中/已完成预览">
    <svg class="ic ic-spin spin"><use href="#i-loader"/></svg>
    <svg class="ic ic-ok"><use href="#i-check"/></svg>
    <span id="c16LoadDoneTxt">全部消息已加载</span>
  </button>
</div>
`;

// —— sup-01 迁入段 C16_LONG 对应子树，原样手抄 ——
const DRAFT_C16_LONG_HTML = `
<div class="sup sup-c16-long">
  <div class="c16-load-earlier-row">
    <button class="btn btn-outlined sm" id="btnLoadEarlier" type="button">加载更早消息（还有 124 条）</button>
  </div>
  <div class="msg-user">我们先检查一下 <code>useChatSessionState</code> 在切回旧会话时的分页游标逻辑。</div>
  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md"><p>默认只拉取最近 20 条消息以保证首屏打开速度；当会话总消息数超过首屏页宽且用户往上翻阅时，顶部会浮现「加载全部消息」胶囊，方便一次拉齐整段上下文。</p></div>
      <div class="toolcard">
        <button class="tc-head" data-toggle="" aria-expanded="false"><span class="tc-ic"><svg class="ic s16"><use href="#i-file"/></svg></span><span><span class="tc-name">Read</span><span class="tc-sub"> src/modules/chat/transcript/LoadAllMessagesOverlay.tsx</span></span><span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>72 行</span><svg class="ic s18 tc-chev"><use href="#i-down"/></svg></button>
        <div class="tc-body"><div class="tc-out">三态：showLoadAllOverlay（待触发）/ isLoadingAllMessages（加载中）/ loadAllJustFinished（已加载自动淡出）</div></div>
      </div>
    </div>
  </div>
  <div class="msg-user">如果我在中间位置看历史消息，底部有快捷回到最新一条的按钮吗？</div>
  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md"><p>有的。当检测到 <code>isUserScrolledUp &amp;&amp; chatMessages.length &gt; 0</code> 时，Composer 顶缘上方居中会浮出一枚圆形「滚动到底部」按钮；点击即平滑回到最新消息并恢复自动跟随。</p></div>
    </div>
  </div>
  <div class="msg-user">好的，顺便再核对一下 compact 412px 下顶部浮层和底部浮钮会不会互相挡住。</div>
  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md"><p>顶部胶囊通过 <code>sticky top: 10px</code> 吸附在转录区上缘，底部按钮锚定在 <code>.composer</code> 顶缘上方 12px，两者分居滚动视口上下两端，且 compact 档触控尺寸统一升至 44×44px。</p></div>
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 C16_FULL 对应子树，原样手抄 ——
const DRAFT_C16_FULL_HTML = `
<div class="sup sup-c16-full">
  <div class="c16-origin-banner"><span>会话起点 · 共 148 条消息已全部加载</span></div>
  <div class="msg-user">开始第 5 期 Chat 面重构，先盘点 SSOT 转录、工具卡与权限横幅的行号锚点。</div>
  <div class="msg-ai" style="--na:var(--a1)">
    <span class="ava"><svg class="ic s18"><use href="#i-claude"/></svg></span>
    <div class="ai-body">
      <div class="md"><p>已完成 148 条历史消息的全量拉取，当前视图已定位到最早一轮对话。顶部绿色「全部消息已加载」胶囊在产品中展示 2.5 秒后自动淡出（<code>prefers-reduced-motion</code> 下保持静止）。</p></div>
      <div class="toolcard">
        <button class="tc-head" data-toggle="" aria-expanded="false"><span class="tc-ic"><svg class="ic s16"><use href="#i-checklist"/></svg></span><span><span class="tc-name">Summary</span><span class="tc-sub"> 会话全文索引就绪 · 148 条</span></span><span class="tc-badge ok"><svg class="ic"><use href="#i-check"/></svg>100%</span><svg class="ic s18 tc-chev"><use href="#i-down"/></svg></button>
        <div class="tc-body"><div class="tc-out">全部历史回合已挂载到转录列表，可继续全文检索或回滚到任意锚点分叉。</div></div>
      </div>
    </div>
  </div>
</div>
`;

// —— sup-01 迁入段 C16_SCROLL 对应子树，原样手抄 ——
const DRAFT_C16_SCROLL_HTML = `
<div class="sup c16-scroll-wrap sup-c16-scrollbtn" id="c16ScrollWrap">
  <button class="c16-scroll-btn" id="c16ScrollBtn" type="button" title="滚动到底部" aria-label="滚动到底部">
    <svg class="ic"><use href="#i-down"/></svg>
  </button>
  <button class="btn btn-outlined sm c16-scroll-restore" id="c16ScrollRestore" type="button">已滚动到底部 · 点击重新演示浮钮</button>
</div>
`;

// ---------------- 批 10d 层壳与静息 DOM 契约 ----------------

test('TranscriptMediaSup 层壳：.sup-c12-tx 单挂（可见性由 #canvas[data-sup] 切片规则决定）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<TranscriptMediaSup />);
  expect(host.firstElementChild!.className).toBe('sup sup-c12-tx');
});

test('TranscriptMediaSup DOM 与 sup-01 迁入段手抄逐树相等（缩略图+失败占位+下载卡+Markdown 内嵌图与失败胶囊）', () => {
  expect(rendered(<TranscriptMediaSup />, '.sup-c12-tx')).toBe(hand(DRAFT_C12_TX_HTML));
});

test('ComposerAttachmentsSup 层壳：.sup-c12-att 单挂（comp-top 托盘位，含 #c12AttReset 恢复钮）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ComposerAttachmentsSup />);
  expect(host.firstElementChild!.className).toBe('sup sup-c12-att');
  expect(host.querySelector('#c12AttGroup')).not.toBeNull();
  expect(host.querySelector('#c12AttReset')!.textContent).toBe('恢复演示附件');
});

test('ComposerAttachmentsSup DOM 与 sup-01 迁入段手抄逐树相等（图片+超限失败+两文件+恢复钮）', () => {
  expect(rendered(<ComposerAttachmentsSup />, '.sup-c12-att')).toBe(hand(DRAFT_C12_ATT_HTML));
});

test('ImageLightboxSup 层壳：.sup dialog-layer lb-layer sup-c12-lb（#canvas 层 dialog 语境）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ImageLightboxSup />);
  expect(host.firstElementChild!.className).toBe('sup dialog-layer lb-layer sup-c12-lb');
  expect(host.querySelector('#c12Lightbox')!.getAttribute('role')).toBe('dialog');
});

test('ImageLightboxSup DOM 与 sup-01 迁入段手抄逐树相等（遮罩+顶栏+下载/关闭+大图）', () => {
  expect(rendered(<ImageLightboxSup />, '#c12Lightbox')).toBe(hand(DRAFT_C12_LB_HTML));
});

test('MarkdownExtensionSup 层壳：三个 .sup 同挂（mermaid/katex/table，可见性由 #canvas[data-sup] 切片放出）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<MarkdownExtensionSup />);
  expect([...host.querySelectorAll(':scope > div')].map((d) => d.className)).toStrictEqual([
    'sup sup-c13-mermaid',
    'sup sup-c13-katex',
    'sup sup-c13-table',
  ]);
});

test('MermaidSup / KatexSup / MdTableSup DOM 与 sup-01 迁入段手抄逐树相等（三态静态呈现=批准形态）', () => {
  expect(rendered(<MermaidSup />, '.sup-c13-mermaid')).toBe(hand(DRAFT_C13_MERMAID_HTML));
  expect(rendered(<KatexSup />, '.sup-c13-katex')).toBe(hand(DRAFT_C13_KATEX_HTML));
  expect(rendered(<MdTableSup />, '.sup-c13-table')).toBe(hand(DRAFT_C13_TABLE_HTML));
});

test('MentionMenuSup / HistoryMenuSup / MentionMirrorSup / HistoryBadgeSup DOM 与 sup-01 迁入段手抄逐树相等', () => {
  expect(rendered(<MentionMenuSup />, '#c14MentionMenu')).toBe(hand(DRAFT_C14_MENTION_HTML));
  expect(rendered(<HistoryMenuSup />, '#c14HistoryMenu')).toBe(hand(DRAFT_C14_HISTORY_HTML));
  expect(rendered(<MentionMirrorSup />, '#c14Mirror')).toBe(hand(DRAFT_C14_MIRROR_HTML));
  expect(rendered(<HistoryBadgeSup />, '#c14HistBox')).toBe(hand(DRAFT_C14_HISTBOX_HTML));
});

test('LoadAllOverlaySup / LoadAllTranscriptSup / ScrollBottomSup DOM 与 sup-01 迁入段手抄逐树相等', () => {
  expect(rendered(<LoadAllOverlaySup />, '.sup-c16-loadall')).toBe(hand(DRAFT_C16_LOADALL_HTML));
  expect(rendered(<LoadAllOverlaySup />, '.sup-c16-loadall-done')).toBe(hand(DRAFT_C16_LOADALL_DONE_HTML));
  expect(rendered(<LoadAllTranscriptSup />, '.sup-c16-long')).toBe(hand(DRAFT_C16_LONG_HTML));
  expect(rendered(<LoadAllTranscriptSup />, '.sup-c16-full')).toBe(hand(DRAFT_C16_FULL_HTML));
  expect(rendered(<ScrollBottomSup />, '#c16ScrollWrap')).toBe(hand(DRAFT_C16_SCROLL_HTML));
});

// ---------------- 批 10d 数据形状派生（锚点 ChatMessageFiles / ComposerAttachment / useFileMentions / useInputHistory / LoadAllMessagesOverlay） ----------------

test('C12 下载卡图标经扩展名派生（压缩包 i-archive、其余 i-file——锚点 ChatMessageFiles 的文件类型图标语义）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<TranscriptMediaSup />);
  const icons = [...host.querySelectorAll('.c12-file-card .c12-file-ic use')].map((u) => u.getAttribute('href'));
  expect(icons).toStrictEqual(['#i-file', '#i-archive']);
});

test('C12 待发附件错误态 has-err + errbar 文案经 error 派生（锚点 ComposerAttachment 的 fileErrors）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <ComposerAttachmentsSup
      items={[
        { kind: 'image', name: 'a.png', src: 'data:', meta: '待发送图片' },
        { kind: 'image', name: 'b.png', src: 'data:', meta: '校验失败', error: '超限' },
        { kind: 'file', name: 'c.zip', size: '1 KB' },
      ]}
    />,
  );
  const imgs = [...host.querySelectorAll('.c12-comp-img')];
  expect(imgs.map((d) => d.className)).toStrictEqual(['c12-comp-img c12-att-item', 'c12-comp-img has-err c12-att-item']);
  expect(imgs[1]!.querySelector('.c12-comp-errbar')!.querySelector('span')!.textContent).toBe('超限');
  expect(imgs[0]!.querySelector('.c12-comp-errbar')).toBeNull();
  // data-lb-meta 逐字透传（不随 error 拼装）
  expect(imgs[1]!.querySelector('.c12-comp-thumb')!.getAttribute('data-lb-meta')).toBe('校验失败');
});

test('C12 附件移除回调随 onRemove 透传（锚点 ComposerAttachment onRemove——组件零状态，处置在接线层）', () => {
  const removed: string[] = [];
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <ComposerAttachmentsSup
      items={[{ kind: 'file', name: 'x.json', size: '1 KB', onRemove: () => removed.push('x.json') }]}
    />,
  );
  expect(host.querySelectorAll('[data-att-rm]').length).toBe(1);
  // 静态渲染不触发点击——回调接线由固定装置/产品承接（QueueCard 同款纪律）
  expect(removed).toStrictEqual([]);
});

test('C14 提及项选中态经 selected 派生（锚点 useFileMentions 的 selectedFileIndex；mi.sel + aria-selected）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <MentionMenuSup items={[{ name: 'A.tsx', path: 'src/A.tsx' }, { name: 'B.tsx', path: 'src/B.tsx' }]} selected={0} />,
  );
  const mis = [...host.querySelectorAll('.mi')];
  expect(mis.map((m) => m.className)).toStrictEqual(['mi sel', 'mi']);
  expect(mis.map((m) => m.getAttribute('aria-selected'))).toStrictEqual(['true', 'false']);
  // 匹配数文案随条目数派生（单串模板字面量）
  expect(host.querySelector('.menu-label')!.textContent).toBe('提及工作区文件 · 匹配 2 项');
});

test('C14 历史项选中态经 selected 派生 + mi-sub 副文本逐字（锚点 useInputHistory 回溯位置回填）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<HistoryMenuSup selected={2} />);
  const mis = [...host.querySelectorAll('.mi')];
  expect(mis[2]!.className).toBe('mi sel');
  expect(mis[2]!.getAttribute('data-hist-idx')).toBe('3/4');
  expect(mis[2]!.getAttribute('data-hist-text')).toBe('整理 C12–C16 四项补稿草案的逻辑锚点差异与待拍板清单');
  // mi-sub 副文本「第 N / M 条」空格排版逐字（样例存全文，不拼装）
  expect(mis[2]!.querySelector('.mi-sub')!.textContent).toBe('第 3 / 4 条 · 8 分钟前');
});

test('C14 镜面高亮与 @ 查询词经 props 派生（锚点 renderInputWithMentions；文本节点单串字面量）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<MentionMirrorSup highlight="src/a.ts" query="@a" />);
  expect(host.querySelector('.c14-hl')!.textContent).toBe('src/a.ts');
  expect(host.querySelector('#c14MirrorQuery')!.textContent).toBe('@a');
  expect(host.querySelector('#c14MirrorQuery')!.className).toBe('c14-at');
  // 回显徽标缺省与选中历史项同文（锚点 useInputHistory：回溯位置回填草稿）
  const badge = document.createElement('div');
  badge.innerHTML = renderToStaticMarkup(<HistoryBadgeSup />);
  expect(badge.querySelector('#c14HistVal')!.textContent).toBe('帮我对比 Transcript.tsx 与 MarkdownImage.tsx 的灯箱关闭焦点逻辑');
  expect(badge.querySelector('#c14HistBadge')!.textContent).toBe('历史 2/4');
});

test('C16 加载全部计数经 total 派生（单串模板字面量——zh-CN chat.json loadAll + (totalMessages)）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<LoadAllOverlaySup total={57} />);
  expect(host.querySelector('#c16LoadAllTxt')!.textContent).toBe('加载全部消息 (57)');
  expect(host.querySelector('#c16LoadAllBtn')!.getAttribute('data-c16-phase')).toBe('idle');
  expect(host.querySelector('#c16LoadDoneTxt')!.textContent).toBe('全部消息已加载');
  // 完成态胶囊的 done 形态静态在 DOM（.c16-loadall-pill.done，切片按状态放出其一）
  expect(host.querySelector('#c16LoadDoneBtn')!.className).toBe('c16-loadall-pill done');
});

test('C16 滚动到底钮文案与恢复钮经 props 派生（锚点 input.scrollToBottom「滚动到底部」）', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<ScrollBottomSup />);
  const btn = host.querySelector('#c16ScrollBtn')!;
  expect(btn.getAttribute('title')).toBe('滚动到底部');
  expect(btn.getAttribute('aria-label')).toBe('滚动到底部');
  expect(host.querySelector('#c16ScrollRestore')!.textContent).toBe('已滚动到底部 · 点击重新演示浮钮');
});
