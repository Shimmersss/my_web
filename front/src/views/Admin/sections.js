// Keep the original URL fragments shareable. Never put form values or filter text in a URL.
export const adminGroups = [
  { name: '账号与积分', items: [
    ['users-panel', '用户管理', '成员 额度 启用 停用 密码 重置 积分'],
    ['transactions-panel', '积分流水', '明细 充值 消耗 退款 账本'],
    ['invite-create-panel', '生成邀请码', '新建 注册'],
    ['invites-panel', '邀请码管理', '历史 撤销 注册'],
    ['billing-panel', '计费与签到', '价格 积分 额度 翻译 演示 抽卡 生图'],
  ] },
  { name: '站点与社区', items: [
    ['access-panel', '栏目权限', '公开 登录 可见范围 节目'],
    ['announcement-panel', '站点公告', '通知'],
    ['community-panel', '留言审核', '回复 点赞 社区'],
    ['ranking-panel', 'GitHub 榜单', '排行榜 雷达 开源 总结'],
  ] },
  { name: '模型与任务', items: [
    ['providers-panel', '通用 API', '模型 论文 翻译 LLM BabelDOC Zotero Tavily'],
    ['presentation-panel', '演示生成', '模型 PPT Codex 幻灯片'],
    ['image-panel', '图片服务', '模型 GPT 生图'],
    ['storage-panel', '任务保留', '清理 配额 文件 数量'],
  ] },
  { name: '月下占卜', items: [
    ['matchmaking-panel', '占卜模型', '塔罗 AI 深度解读'],
    ['matchmaking-billing-panel', '解读计费', '塔罗 AI 深度解读 积分'],
    ['matchmaking-trial-panel', '内测码', '试用 历史 邀请码'],
  ] },
]

export function adminSection(hash) {
  const key = (hash || '').replace(/^#/, '')
  return adminGroups.some(group => group.items.some(([id]) => id === key)) ? key : 'users-panel'
}

export function filterSections(query) {
  const text = query.normalize('NFKC').toLowerCase().trim()
  return adminGroups.map(({ name, items }) => ({
    name,
    items: items.filter(([, label, tags]) => (name + ' ' + label + ' ' + tags).toLowerCase().includes(text)),
  })).filter(group => group.items.length)
}
