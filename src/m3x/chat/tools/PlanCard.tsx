// src/m3x/chat/tools/PlanCard.tsx —— plan 变体（任务 5.3）。SSOT design-X1-refine-412.html
// L353–359 的 DOM 逐字契约：.plan-card（虚线卡）> .pc-t（i-checklist 图标 + 标题）+ ol > li。
// 无 tc-head（ExitPlanMode 的呈现形态，demo L1233–1243 同款）；数据来自注册表
// exit_plan_mode 的 getContentProps（plan 文本，逐非空行一项）。
import { Icon } from '@/m3x/ui/Icon'

export function PlanCard({ title, items }: { title: string; items: ReadonlyArray<string> }) {
  return (
    <div className="plan-card">
      <div className="pc-t">
        <Icon id="i-checklist" size={18} />
        {title}
      </div>
      <ol>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
    </div>
  )
}
