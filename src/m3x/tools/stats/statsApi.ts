// src/m3x/tools/stats/statsApi.ts —— Project Stats 的取数通道（X1-412 第 6 期任务 6，DEC-10）。
// 真实数据走既有插件 rpc 代理：`GET /api/plugins/project-stats/rpc/stats?path=<projectPath>`
// （server/modules/plugins/plugins.routes.ts:37 的 router.all('/:name/rpc/*') 既有转发，**不改服务端
// 路由**）；客户端经 api.plugins.rpc（既有 authenticatedFetch 通道，带鉴权头）。载荷形状 =
// bundled-plugins/project-stats/dist/server.js 的 getStats 返回（L99-103 应答段）。
// 失败/插件停用由调用方（StatsSurface 产品面）兜底为三卡「—」+ console.warn（SSOT 未画错误态——
// 缺口随任务 8 的 C27 补稿请用户定）。
import { api, readApiJson } from '@/shared/api'

/** getStats 的载荷形状（bundled-plugins/project-stats/dist/server.js）。 */
export type ProjectStatsPayload = {
  totalFiles: number
  totalLines: number
  totalSize: number
  /** [扩展名（带点，如 '.ts'）, 文件数] 按文件数降序，至多 12 条。 */
  byExtension: ReadonlyArray<readonly [string, number]>
  /** 最大的文件（相对路径 + 字节数），按 size 降序，至多 6 条。 */
  largest: ReadonlyArray<{ name: string; size: number }>
  /** 最近修改的文件（相对路径 + mtimeMs），按 mtime 降序，至多 6 条。 */
  recent: ReadonlyArray<{ name: string; mtime: number }>
}

/** rpc 转发的相对路径（= api.plugins.rpc 的 path 参数）：`stats?path=<encodeURIComponent(projectPath)>`。 */
export const statsRpcPath = (projectPath: string): string => `stats?path=${encodeURIComponent(projectPath)}`

/** 取项目统计（DEC-10 真实数据通道）。 */
export const fetchProjectStats = async (projectPath: string): Promise<ProjectStatsPayload> =>
  readApiJson<ProjectStatsPayload>(await api.plugins.rpc('project-stats', 'GET', statsRpcPath(projectPath)))
