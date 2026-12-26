import { resolveMenuPath } from './navigation.js'

const states = {
  creating: ['active', '准备中'], queued: ['active', '排队中'],
  translating: ['active', '翻译中'], generating: ['active', '生成中'],
  completed: ['done', '已完成'], error: ['failed', '失败'], failed: ['failed', '失败'],
  cancelled: ['cancelled', '已取消']
}

export function taskRows(tasks, byKey) {
  if (!Array.isArray(tasks)) return []
  return tasks.flatMap(task => {
    if (typeof task?.taskId !== 'string' || !task.taskId.trim() || !['Translate', 'Contact', 'ImageGenerate'].includes(task.feature)) return []
    const tool = byKey.get(task.feature)
    if (!tool || tool.needsLogin) return []
    const [group, label] = Object.hasOwn(states, task.status) ? states[task.status] : ['other', '状态未知']
    return [{
      ...task, label, group, toolTitle: tool.title,
      to: { path: resolveMenuPath(task.feature), query: { taskId: task.taskId } }
    }]
  })
}
