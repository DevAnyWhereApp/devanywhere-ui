// src/m3x/chat/tools/ChecklistCard.tsx —— Checklist 变体的体（任务 5.3）。SSOT
// design-X1-refine-412.html L339–351 的 DOM 契约：.todo-rows > .todo.done/.doing
// （.tic 图标 + .tt 文本 + .tag 计数标签）+ .wavy 进度（进度件独立在 Wavy.tsx，
// 这里按 todo 数据组合进卡体）。todo 数据来自注册表 TodoWrite/TodoRead 的
// getContentProps（todos: TodoItem[]），三态映到 SSOT 行：completed → done/完成、
// in_progress → doing/进行中、其余 → 待办（与 SSOT demo L1227–1244 逐字同款）。
import type { TodoItem } from '@/shared/types'
import { checklistProgress } from '@/m3x/chat/tools/variants'
import { Wavy } from '@/m3x/chat/tools/Wavy'
import { Icon } from '@/m3x/ui/Icon'

const ROW_OF_STATUS = {
  completed: { className: 'todo done', icon: 'i-check-circle', tag: '完成' },
  in_progress: { className: 'todo doing', icon: 'i-loader', tag: '进行中' },
  pending: { className: 'todo', icon: 'i-checklist', tag: '待办' },
} as const

export function ChecklistCard({ todos }: { todos: ReadonlyArray<TodoItem> }) {
  const progress = checklistProgress(todos)
  return (
    <>
      <div className="todo-rows">
        {todos.map((todo, index) => {
          const row = ROW_OF_STATUS[todo.status === 'completed' ? 'completed' : todo.status === 'in_progress' ? 'in_progress' : 'pending']
          return (
            <div className={row.className} key={todo.id ?? `${todo.content}-${index}`}>
              <span className="tic">
                <Icon id={row.icon} />
              </span>
              <span className="tt">{todo.content}</span>
              <span className="tag">{row.tag}</span>
            </div>
          )
        })}
      </div>
      {progress.total > 0 && (
        <Wavy value={progress.percent} label={progress.label} ariaLabel={progress.ariaLabel} />
      )}
    </>
  )
}
