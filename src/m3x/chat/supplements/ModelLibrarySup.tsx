// src/m3x/chat/supplements/ModelLibrarySup.tsx —— 补稿 C03 模型库（批 10a：批准草案
// design-X1-412-sup-01-draft-c03-c06.html 的 #dlgModelLib 段，2026-12-04 用户整体批准，已迁入
// sup-01——DOM 契约与静态中文以 sup-01 迁入段为准，chatSupplements.test.tsx 的手抄常量同文钉死）。
// 层壳 .dialog-layer.sup#dlgModelLib 常挂、零内部开合状态：可见性与分支全由
// #canvas[data-sup="c03-modellib(-custom-only)"] 的切片规则放出（sup-01 同机制，c10 面板同款）——
// 两状态分支同挂：ml-mode-add / ml-only-off / ml-builtins-list / ml-custom-row-confirm 归
// c03-modellib；ml-mode-edit / ml-only-on / ml-builtins-hidden / ml-custom-row-plain 归
// c03-modellib-custom-only。逻辑锚点（数据形状，只读，禁改）：
// src/modules/chat/modals/ModelLibraryPanel.tsx —— PROVIDERS 胶囊（Q1 批准补齐 Kimi 共 6 项，
// 锚点 5 项）、customModels（recordId + 行内 confirmDeleteRecordId 二次确认）、predefinedModels
// （只读锁行）、notice 编辑成功提示、onDone → 顶栏「返回模型列表」。锚点 L94 读了
// providerEffortLevels 但 JSX 未渲染——Q2 落定留白不造 UI，本文件没有任何推理力度字段。
// 组件零样式（样式全在 s22-sup 切片；width:100% / display:flex 两处内联是批准草案静态标记的
// 契约内联，CostDialog 先例）；演示值 = 草案静态样例作缺省 props，产品接线传真实数据。
import { Fragment, type FormEvent } from 'react'

import type { LLMProvider } from '@/shared/types'

/** 胶囊数据（锚点 PROVIDERS：id + label；icon/mg 二选一——草案里 Claude/ZCode 用图标，其余用首字母块）。 */
export type ModelLibraryProvider = { id: LLMProvider; label: string; icon?: string; mg?: string }

/** 自定义模型（锚点 customModels：带 recordId，行内二次确认以 recordId 对齐）。 */
export type ModelLibraryCustomModel = { recordId: number; name: string; modelId: string }

/** 内置模型（锚点 predefinedModels：只读锁行）。 */
export type ModelLibraryPredefinedModel = { label: string; modelId: string }

// Q1（批准落定）：锚点 PROVIDERS 5 项缺 kimi，sup-01 C02 有 6 项——补齐 6 项；胶囊次序照草案迁入段。
const DEMO_PROVIDERS: ReadonlyArray<ModelLibraryProvider> = [
  { id: 'claude', label: 'Claude', icon: 'i-claude' },
  { id: 'codex', label: 'Codex', mg: 'Cx' },
  { id: 'cursor', label: 'Cursor', mg: 'Cu' },
  { id: 'opencode', label: 'OpenCode', mg: 'OC' },
  { id: 'zcode', label: 'ZCode', icon: 'i-zcode' },
  { id: 'kimi', label: 'Kimi', mg: 'K' },
]

// 草案静态样例：你的模型 2 项（Gateway Sonnet 常规行；Gateway Haiku 挂二次确认）、内置 3 项。
const DEMO_CUSTOM_MODELS: ReadonlyArray<ModelLibraryCustomModel> = [
  { recordId: 1, name: 'Gateway Sonnet', modelId: 'claude-sonnet-4-6' },
  { recordId: 2, name: 'Gateway Haiku', modelId: 'claude-haiku-4-5-gw' },
]
const DEMO_PREDEFINED_MODELS: ReadonlyArray<ModelLibraryPredefinedModel> = [
  { label: 'Claude Sonnet 4.5', modelId: 'claude-sonnet-4-5' },
  { label: 'Claude Opus 4.1', modelId: 'claude-opus-4-1' },
  { label: 'Claude Haiku 4.5', modelId: 'claude-haiku-4-5' },
]

const stopSubmit = (e: FormEvent<HTMLFormElement>): void => { e.preventDefault() }

type ModelLibrarySupProps = {
  /** Provider 胶囊（锚点 PROVIDERS；缺省 Q1 六项：claude/codex/cursor/opencode/zcode/kimi）。 */
  providers?: ReadonlyArray<ModelLibraryProvider>
  /** 选中胶囊（锚点 selectedProvider；缺省 claude = 草案 .ppill.on 位）。 */
  selectedProvider?: LLMProvider
  /** 你的模型（锚点 customModels）；缺省草案 2 项样例。 */
  customModels?: ReadonlyArray<ModelLibraryCustomModel>
  /** 内置模型（锚点 predefinedModels）；缺省草案 3 项样例。计数徽标 = 数组长度。 */
  predefinedModels?: ReadonlyArray<ModelLibraryPredefinedModel>
  /** 行内二次确认的目标（锚点 confirmDeleteRecordId）；缺省指向 Gateway Haiku。非空时该模型挂 confirm/plain 两分支（CSS 按状态放出其一）。 */
  confirmDeleteRecordId?: number | null
  /** 编辑表单的模型（锚点 editing）；缺省 Gateway Sonnet（编辑态演示值 = 草案输入框 value）。 */
  editing?: ModelLibraryCustomModel | null
  /** 编辑成功提示条文案（锚点 notice）；缺省草案「Gateway Sonnet 已更新。」。 */
  editNotice?: string | null
  onBack?: () => void
  onClose?: () => void
  onCancelEdit?: () => void
  onProviderSelect?: (id: LLMProvider) => void
  onToggleOnly?: (next: boolean) => void
  onEdit?: (m: ModelLibraryCustomModel) => void
  onDeleteRequest?: (m: ModelLibraryCustomModel) => void
  onConfirmDelete?: (m: ModelLibraryCustomModel) => void
  onCancelDelete?: () => void
}

export function ModelLibrarySup({
  providers = DEMO_PROVIDERS,
  selectedProvider = 'claude',
  customModels = DEMO_CUSTOM_MODELS,
  predefinedModels = DEMO_PREDEFINED_MODELS,
  confirmDeleteRecordId = 2,
  editing = DEMO_CUSTOM_MODELS[0],
  editNotice = 'Gateway Sonnet 已更新。',
  onBack,
  onClose,
  onCancelEdit,
  onProviderSelect,
  onToggleOnly,
  onEdit,
  onDeleteRequest,
  onConfirmDelete,
  onCancelDelete,
}: ModelLibrarySupProps) {
  return (
    <div className="dialog-layer sup" id="dlgModelLib">
      <div className="dlg-scrim" data-dlg-close="" onClick={onClose} />
      <div className="dlg wide" role="dialog" aria-modal="true" aria-label="模型库">
        <div className="set-main">
          <div className="set-head">
            <span className="dlg-ic"><svg className="ic"><use href="#i-layers" /></svg></span>
            <div className="dlg-head-text">
              <h2>模型库</h2>
              <div className="dlg-sub">添加提供者支持的模型 ID；内置模型保持只读锁定。</div>
            </div>
            {/* onDone → 顶栏「返回模型列表」（锚点消费方语义）。 */}
            <button className="btn btn-outlined sm" type="button" id="mlBackBtn" onClick={onBack}><svg className="ic s16"><use href="#i-back" /></svg>返回模型列表</button>
            <button className="icon-btn" type="button" data-dlg-close="" aria-label="关闭模型库" title="关闭" onClick={onClose}><svg className="ic s20"><use href="#i-close" /></svg></button>
          </div>

          <div className="set-body">
            <div className="pillbar ml-provs" role="tablist" aria-label="提供者">
              {providers.map((p) => (
                <button
                  key={p.id}
                  className={`ppill${p.id === selectedProvider ? ' on' : ''}`}
                  role="tab"
                  aria-selected={p.id === selectedProvider ? 'true' : 'false'}
                  data-ml-prov={p.id}
                  onClick={() => onProviderSelect?.(p.id)}
                >{p.icon ? <svg className="ic s16"><use href={`#${p.icon}`} /></svg> : <span className="mg">{p.mg}</span>}{p.label}</button>
              ))}
            </div>

            <div className="ml-grid">
              {/* 草案两表单的 onsubmit="return false" 是草案页防提交的内联属性，React 无法表达
                  （React 对 on* 非事件属性一律丢弃，实测大小写变体均拦）；对账 W1 只比 data-* 属性，
                  不受影响——这里以 onSubmit preventDefault 承接同一语义，测试常量同步省略该属性
                  （申报：lane5-report-batch10a.md「逐字迁移保真」）。 */}
              <form className="sup ml-form ml-mode-add" onSubmit={stopSubmit}>
                <div className="ml-form-head">
                  <div>
                    <div className="ml-form-t">添加自定义模型</div>
                    <div className="ml-form-d">模型 ID 将按原文发送给 Claude。</div>
                  </div>
                </div>
                <label className="ml-field">
                  <span className="ml-fl">模型名称</span>
                  <input className="tfield" placeholder="例如：GPT-5.5 Pro" maxLength={80} aria-label="模型名称" />
                </label>
                <label className="ml-field">
                  <span className="ml-fl">模型 ID</span>
                  <input className="tfield mono" placeholder="例如：claude-sonnet-4-6" maxLength={200} spellCheck={false} aria-label="模型 ID" />
                  <span className="ml-help">使用提供者 CLI 接受的准确标识符，不能包含空格。</span>
                </label>
                <button className="btn btn-filled" type="submit" style={{ width: '100%' }}><svg className="ic"><use href="#i-add" /></svg>添加模型</button>
              </form>

              <form className="sup ml-form ml-mode-edit" onSubmit={stopSubmit}>
                <div className="ml-form-head">
                  <div>
                    <div className="ml-form-t">编辑自定义模型</div>
                    <div className="ml-form-d">模型 ID 将按原文发送给 Claude。</div>
                  </div>
                  <button className="icon-btn small" type="button" id="mlCancelEdit" aria-label="取消编辑" title="取消编辑" onClick={onCancelEdit}><svg className="ic s16"><use href="#i-close" /></svg></button>
                </div>
                <label className="ml-field">
                  <span className="ml-fl">模型名称</span>
                  <input className="tfield" defaultValue={editing?.name} maxLength={80} aria-label="模型名称" />
                </label>
                <label className="ml-field">
                  <span className="ml-fl">模型 ID</span>
                  <input className="tfield mono" defaultValue={editing?.modelId} maxLength={200} spellCheck={false} aria-label="模型 ID" />
                  <span className="ml-help">使用提供者 CLI 接受的准确标识符，不能包含空格。</span>
                </label>
                {editNotice !== null && (
                  <div className="ml-notice" role="status"><svg className="ic"><use href="#i-check-circle" /></svg>{editNotice}</div>
                )}
                <button className="btn btn-filled" type="submit" style={{ width: '100%' }}><svg className="ic"><use href="#i-check" /></svg>保存更改</button>
              </form>

              <div className="ml-lists">
                <section>
                  <div className="ml-sec-head">
                    <div>
                      <div className="set-sec">你的模型</div>
                      <div className="ml-sec-sub">可编辑，保存在 auth.db</div>
                    </div>
                    <span className="statuschip off">{customModels.length}</span>
                  </div>

                  <div className="set-row sup ml-only-off">
                    <span className="rt">
                      <span className="rn">仅使用我的模型</span>
                      <span className="rs">在所有模型选择器中隐藏 Claude 的内置模型，并将您的第一个模型设为默认模型。在您添加模型之前，内置模型仍会显示。</span>
                    </span>
                    <button className="switch" type="button" role="switch" aria-checked="false" aria-label="仅使用我的模型" data-ml-toggle-only="on" onClick={() => onToggleOnly?.(true)}><span className="thumb"></span></button>
                  </div>

                  <div className="set-row sup ml-only-on">
                    <span className="rt">
                      <span className="rn">仅使用我的模型</span>
                      <span className="rs">已启用：所有模型选择器仅列出下方自定义模型，并以第一个为默认。</span>
                    </span>
                    <button className="switch on" type="button" role="switch" aria-checked="true" aria-label="仅使用我的模型" data-ml-toggle-only="off" onClick={() => onToggleOnly?.(false)}><span className="thumb"></span></button>
                  </div>

                  <div className="ml-stack" style={{ display: 'flex' }}>
                    {customModels.map((m) =>
                      m.recordId === confirmDeleteRecordId ? (
                        // 二次确认分支：confirm 行（c03-modellib 放出）与 plain 行（custom-only 放出）
                        // 同挂，CSS 切片按状态放出其一（组件不持有开合状态）。
                        <Fragment key={m.recordId}>
                          <div className="set-row ml-custom sup ml-custom-row-confirm">
                            <div className="ml-custom-top">
                              <span className="rt">
                                <span className="ml-custom-name"><span className="rn">{m.name}</span><span className="statuschip ok">自定义</span></span>
                                <span className="rs mono">{m.modelId}</span>
                              </span>
                            </div>
                            <div className="ml-confirm">
                              <span>从所有模型选择器中删除此模型？</span>
                              <span className="ml-confirm-acts">
                                <button className="btn btn-text sm" type="button" onClick={onCancelDelete}>取消</button>
                                <button className="btn btn-err sm" type="button" onClick={() => onConfirmDelete?.(m)}>删除</button>
                              </span>
                            </div>
                          </div>
                          <div className="set-row ml-custom sup ml-custom-row-plain">
                            <CustomRowModel model={m} onEdit={onEdit} onDeleteRequest={onDeleteRequest} />
                          </div>
                        </Fragment>
                      ) : (
                        <div className="set-row ml-custom" key={m.recordId}>
                          <CustomRowModel model={m} onEdit={onEdit} onDeleteRequest={onDeleteRequest} />
                        </div>
                      ),
                    )}
                  </div>
                </section>

                <section>
                  <div className="ml-sec-head">
                    <div>
                      <div className="set-sec">内置模型</div>
                      <div className="ml-sec-sub">由 DevAnyWhere 维护，只读</div>
                    </div>
                    <span className="statuschip off sup ml-builtins-list">{predefinedModels.length}</span>
                  </div>

                  <div className="sup ml-readonly-group ml-builtins-list">
                    {predefinedModels.map((p) => (
                      <div className="set-row" key={p.modelId}>
                        <span className="ic-l"><svg className="ic"><use href="#i-lock" /></svg></span>
                        <span className="rt"><span className="rn">{p.label}</span><span className="rs mono">{p.modelId}</span></span>
                      </div>
                    ))}
                  </div>

                  <div className="sup ml-dashed ml-builtins-hidden" role="status">
                    <svg className="ic"><use href="#i-info" /></svg>
                    <span>开启“仅使用我的模型”时，这些模型不会出现在模型选择器中。</span>
                  </div>
                </section>
              </div>
            </div>
          </div>

          <div className="cmd-foot">
            <span className="cmd-foot-tip"><svg className="ic"><use href="#i-info" /></svg><span>按 Esc 关闭弹窗。</span></span>
            <button className="btn btn-filled sm" type="button" data-dlg-close="" onClick={onClose}>关闭</button>
          </div>
        </div>
      </div>
    </div>
  )
}

// 自定义行本体（ml-custom-top：名称 + 自定义徽标 / mono 模型 ID / 编辑与删除动作钮）。
// aria-label/title 带模型名（锚点行内动作语义；草案逐字「编辑 Gateway Sonnet」等由数据拼出）。
function CustomRowModel({ model, onEdit, onDeleteRequest }: {
  model: ModelLibraryCustomModel
  onEdit?: (m: ModelLibraryCustomModel) => void
  onDeleteRequest?: (m: ModelLibraryCustomModel) => void
}) {
  return (
    <>
      <div className="ml-custom-top">
        <span className="rt">
          <span className="ml-custom-name"><span className="rn">{model.name}</span><span className="statuschip ok">自定义</span></span>
          <span className="rs mono">{model.modelId}</span>
        </span>
        <span className="ml-custom-acts">
          <button className="icon-btn small" type="button" aria-label={`编辑 ${model.name}`} title="编辑" onClick={() => onEdit?.(model)}><svg className="ic s16"><use href="#i-edit" /></svg></button>
          <button className="icon-btn small" type="button" aria-label={`删除 ${model.name}`} title="删除" onClick={() => onDeleteRequest?.(model)}><svg className="ic s16"><use href="#i-delete" /></svg></button>
        </span>
      </div>
    </>
  )
}
