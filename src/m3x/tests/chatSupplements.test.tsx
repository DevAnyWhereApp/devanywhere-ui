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
