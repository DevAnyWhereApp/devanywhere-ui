// src/m3x/chat/perm/ElicitationPanel.tsx —— MCP 问卷（elicitation）的 m3x 面板（任务 5.4）。
// DOM 逐元素等于补稿 design-X1-412-sup-01.html L1657–1681 的 .sup.qpanel.sup-qpanel-elicitation
// 标记（qp-card：qp-ic.warn + qp-title( qp-tag) + 拒绝钮 / qp-q / qp-form（qp-field 文本框
// tfield、seg2.qp-seg 单选、qp-row+switch 开关）/ qp-err[role=alert] / qp-foot）。
// 决策语义对齐逻辑层 McpElicitationPanel（src/modules/chat/tools/InteractiveRenderers）：提交 =
// allow + 按字段 key 收集的 content（choice 送选中项文本、boolean 恒送 true/false），拒绝 =
// allow:false（头部 ✕ 与 footer「拒绝」同语义）。字段吃 display 层的最小规格（ElicitationField）；
// 请求 requestedSchema → 字段的解析仍属逻辑层 readFields，接线层（任务 9）负责映射——逻辑层禁改。
// qp-err 为展示态 prop（补稿静态演示常显的错误行）；组件不发 snack（console.info + 回调 prop 纪律）。
import { useCallback, useState } from 'react'

import { Icon } from '@/m3x/ui/Icon'

export type ElicitationField =
  | { key: string; label: string; kind: 'text'; initial?: string }
  | { key: string; label: string; kind: 'choice'; choices: ReadonlyArray<string>; initial?: number }
  | { key: string; label: string; kind: 'boolean'; initial?: boolean; ariaLabel?: string }

/** onDecide 的载荷：提交带按 key 收集的内容；拒绝（头部 ✕ / footer 拒绝）= allow:false。 */
export type ElicitationPanelDecision =
  | { allow: true; content: Record<string, string | number | boolean> }
  | { allow: false }

type ElicitationPanelProps = {
  /** qp-title 的服务器侧标题（补稿演示：github-mcp 请求输入）。 */
  title: string
  /** qp-title 内的 qp-tag 徽标（补稿演示：MCP）；缺省不渲染。 */
  tag?: string
  /** qp-q 的说明行。 */
  message: string
  fields: ReadonlyArray<ElicitationField>
  /** qp-err[role=alert] 的展示态错误文案；缺省不渲染错误行。 */
  error?: string
  /** qp-hint 的脚注文案。 */
  hint?: string
  /** 决策回调（提交/拒绝；接线层补 requestId 进 permissionPanelRegistry 的 onDecision）。 */
  onDecide: (decision: ElicitationPanelDecision) => void
}

type FieldValue = string | number | boolean

export function ElicitationPanel({ title, tag, message, fields, error, hint, onDecide }: ElicitationPanelProps) {
  const [values, setValues] = useState<Record<string, FieldValue>>(() =>
    Object.fromEntries(fields.map((field) => [field.key, field.initial ?? (field.kind === 'boolean' ? false : '')])),
  )

  const setValue = useCallback((key: string, value: FieldValue) => {
    setValues((prev) => ({ ...prev, [key]: value }))
  }, [])

  const submit = useCallback(() => {
    // choice 字段内部持位置（''/-1 = 未选），提交换出选项文本（McpElicitationPanel 的
    // buildContent 同语义）；boolean 恒送 true/false。
    const content: Record<string, string | number | boolean> = {}
    for (const field of fields) {
      const value = values[field.key]
      if (field.kind === 'choice') {
        const index = typeof value === 'number' ? value : -1
        if (index >= 0) content[field.key] = field.choices[index] ?? ''
        continue
      }
      if (field.kind === 'boolean') {
        content[field.key] = value === true
        continue
      }
      const text = typeof value === 'string' ? value : ''
      if (text) content[field.key] = text
    }
    onDecide({ allow: true, content })
  }, [fields, values, onDecide])

  const decline = useCallback(() => {
    onDecide({ allow: false })
  }, [onDecide])

  return (
    <div className="sup qpanel sup-qpanel-elicitation">
      <div className="qp-card" role="region" aria-live="polite" aria-label="MCP 服务器请求输入">
        <div className="qp-head">
          <span className="qp-ic warn"><Icon id="i-network" /></span>
          <span className="qp-title">
            {title}
            {tag && <span className="qp-tag">{tag}</span>}
          </span>
          <button className="icon-btn small" aria-label="拒绝" title="拒绝" onClick={decline}>
            <Icon id="i-close" size={16} />
          </button>
        </div>
        <div className="qp-q">{message}</div>
        <div className="qp-form">
          {fields.map((field) => {
            if (field.kind === 'boolean') {
              const checked = values[field.key] === true
              return (
                <div className="qp-row" key={field.key}>
                  <span>{field.label}</span>
                  <button
                    className="switch"
                    role="switch"
                    aria-checked={checked}
                    aria-label={field.ariaLabel ?? field.label}
                    onClick={() => setValue(field.key, !checked)}
                  >
                    <span className="thumb" />
                  </button>
                </div>
              )
            }
            if (field.kind === 'choice') {
              const picked = typeof values[field.key] === 'number' ? (values[field.key] as number) : -1
              return (
                <div className="qp-field" key={field.key}>
                  <span className="qp-fl">{field.label}</span>
                  <div className="seg2 qp-seg" data-seg="">
                    {field.choices.map((choice, index) => (
                      <button
                        key={choice}
                        className={index === picked ? 'on' : undefined}
                        onClick={() => setValue(field.key, index)}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                </div>
              )
            }
            return (
              <label className="qp-field" key={field.key}>
                <span className="qp-fl">{field.label}</span>
                <input
                  className="tfield"
                  value={typeof values[field.key] === 'string' ? (values[field.key] as string) : ''}
                  aria-label={field.label}
                  onChange={(event) => setValue(field.key, event.target.value)}
                />
              </label>
            )
          })}
        </div>
        {error && (
          <div className="qp-err" role="alert">
            <Icon id="i-shield-alert" size={16} />
            {error}
          </div>
        )}
        <div className="qp-foot">
          <span className="qp-hint">{hint}</span>
          <span className="qp-acts">
            <button className="btn btn-text sm" onClick={decline}>拒绝</button>
            <button className="btn btn-filled sm" onClick={submit}>提交</button>
          </span>
        </div>
      </div>
    </div>
  )
}
