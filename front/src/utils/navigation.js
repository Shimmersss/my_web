import { routeAccessDecision } from './routeAccess.js'

export const tools = [
  { key: 'Translate', path: '/translate', title: '论文翻译', description: '保留原文排版，生成双语 PDF', group: '研究', aliases: '翻译 图片 OCR 译文 translate' },
  { key: 'Publications', path: '/publications', title: '文献库', description: '浏览分组、阅读论文和导出引用', group: '研究', aliases: 'Zotero 文献检索 PDF BibTeX RIS 文献夹 引用 去重 题录' },
  { key: 'Contact', path: '/contact', title: 'PPT 生成', description: '用资料制作演示文稿或幻灯片', group: '创作', aliases: 'PPTX HTML 演示文稿 答辩 slides PDF 选段 摘录' },
  { key: 'ImageGenerate', path: '/image-generate', title: 'GPT 生图', description: '从文字生成图片，或编辑参考图', group: '创作', aliases: 'AI 绘画 图像 image 文生图' },
  { key: 'Excerpt', path: '/excerpt', title: '摘录整理', description: '本地提取 PDF 文字，整理段落', group: '研究', aliases: '复制 排版 文本清理 断行 断词 阅读 取文 连字符 text 选段', local: true },
  { key: 'MindMap', path: '/mind-map', title: '思维导图', description: '把大纲画成图，接着复习或排练', group: '研究', aliases: '导图 脑图 知识结构 大纲 提纲 思维 mindmap mind map Markdown 分支', local: true },
  { key: 'Recall', path: '/recall', title: '拾贝复习', description: '自己做卡片，按记忆进度复习', group: '研究', aliases: '闪卡 复习卡片 FSRS 间隔记忆 背单词 问答 填空 flashcards 背诵', local: true },
  { key: 'Rehearsal', path: '/rehearsal', title: '演讲排练', description: '逐页练习，回听录音和对照用时', group: '创作', aliases: '演讲 讲稿 答辩 录音 波形 提词 PDF 练习 彩排 计时 讲话 speech rehearsal', local: true },
  { key: 'Focus', path: '/focus', title: '专注列车', description: '留一段不被打扰的时间', group: '休闲', aliases: '计时器 番茄钟 专注 自习室 海浪 雨声 车窗 明信片 focus pomodoro', local: true },
  { key: 'Media', path: '/media', title: '放映馆', description: '找资源、编排剧集与续播', group: '休闲', login: true, aliases: '资源站 视频 媒体库 影视 电影 追剧 剧集 播客 跨站搜索 音频 收藏 media' },
  { key: 'PostGame', path: '/post-game', title: '海风投递', description: '借一阵海风，把信投进邮箱', group: '休闲', aliases: '猫 物理 投信 邮差 海风 投递 弹跳 游戏 邮票 Matter 邮局', local: true },
  { key: 'Puzzle', path: '/puzzle', title: '风景拼图', description: '拼回沿途风景，也能用自己的照片', group: '休闲', aliases: '拼图 拼块 图片 益智 游戏 照片 jigsaw puzzle', local: true },
  { key: 'Observatory', path: '/observatory', title: '海边天文台', description: '转动时间，寻找星座和行星', group: '休闲', aliases: '天文 星空 星图 星座 行星 观星 月相 寻星 游戏 望远镜 月亮 astronomy', local: true },
  { key: 'Chess', path: '/chess', title: '海湾棋桌', description: '和朋友下一盘，或独自练习残局', group: '休闲', aliases: '棋局 双人 国际象棋 人机 棋谱 残局 游戏 chess', local: true },
  { key: 'Island', path: '/island', title: '口袋海岛', description: '画出一座岛，看潮水漫过沙滩', group: '休闲', aliases: '岛屿 沙盘 造陆 地形 潮汐 种树 游戏 沙盒 sandbox island', local: true },
  { key: 'Passport', path: '/passport', title: '海岸集章册', description: '收集五站印章，制作明信片', group: '休闲', aliases: '旅行 手账 收集 盖章 游戏 贴纸 花火 passport', local: true },
  { key: 'Matchmaking', path: '/tarot-reading', title: '月下占卜', description: '选牌阵，读此刻的牌意', group: '月下', aliases: '塔罗 解读 运势 tarot' },
  { key: 'MoonlitCollection', path: '/moonlit-collection', title: '月下收藏库', description: '翻阅 110 款动态主题', group: '月下', aliases: '图鉴 闪卡 塔罗 收藏 22 张牌 放映' },
  { key: 'MoonlitDraw', path: '/moonlit-draw', title: '月下抽卡', description: '用积分抽取独立主题卡', group: '月下', login: true, aliases: '塔罗 抽取 抽卡 十连' },
  { key: 'News', path: '/news', title: 'GitHub 项目', description: '发现开源项目，查看周榜和月榜', group: '社区', aliases: '开源 代码 排行榜 star 仓库' },
  { key: 'Guestbook', path: '/guestbook', title: '留言板', description: '提建议、交流和回复留言', group: '社区', aliases: '评论 反馈' },
  { key: 'Tasks', path: '/tasks', title: '我的任务', description: '查看翻译、演示和生图进度', group: '个人', login: true, aliases: '最近 历史 下载 结果 工作记录' },
  { key: 'DownloadApp', path: '/download-app', title: '下载 App', group: '个人', aliases: '安卓 Android' },
  { key: 'Admin', path: '/admin', title: '管理后台', group: '个人', aliases: '管理 用户 邀请码' }
]

const byKey = new Map(tools.map(tool => [tool.key, tool]))

export function resolveMenuPath(key) {
  return byKey.get(key)?.path || ''
}

export function visibleTools(auth, androidWeb = false) {
  return tools.flatMap(tool => {
    const key = tool.key
    if (auth.isPaused(key)) return []
    if (key === 'DownloadApp' && !(androidWeb && auth.isLoggedIn)) return []
    if (auth.isMatchmakingTrial && (tool.login || tool.local || key === 'DownloadApp')) return []
    const level = auth.visibility[key] || (tool.login ? 'USER' : 'PUBLIC')
    if (level === 'ROOT' && !auth.isRoot) return []
    const decision = routeAccessDecision({
      visibility: key, level, trialEntry: key === 'Matchmaking',
      isLoggedIn: auth.isLoggedIn, isRoot: auth.isRoot, isMatchmakingTrial: auth.isMatchmakingTrial
    })
    if (decision === 'forbidden') return []
    return [{ ...tool, needsLogin: decision === 'login' }]
  })
}

const journeys = [
  ['aurora', '极光海岸', '极光 星空 北极光 aurora 光绘 画星', '拍下极光，点「光绘」在夜空画星'],
  ['night', '星夜车窗', '星夜 星光 银河 夜景 星轨 星夜航线', '沿着夜空画一条星轨'],
  ['sunset', '黄昏车窗', '黄昏 日落 夕阳 萤火 黄昏流萤', '在夕阳下唤起萤火'],
  ['rain', '雨天车窗', '下雨 雨景 雨天 雨滴', '伸手擦开窗上的雾气'],
  ['', '车窗漫游', '车窗 明信片 看风景 沉浸 postcard', '拍下眼前的景色，做一张明信片'],
]

export function findTools(items, query) {
  const text = query.normalize('NFKC').trim().toLowerCase()
  if (!text) return items
  const parts = text.split(/\s+/)
  const station = items.find(item => item.key === 'Focus')
  // Inherit the same visibility and pause rules as the regular timer.
  const scenes = station ? journeys.flatMap(([sky, title, keywords, description]) => {
    const words = [title, keywords, '车窗 风景'].join(' ')
    if (!parts.every(word => words.includes(word))) return []
    return [{ ...station, title, description, group: '风景', path: station.path + '?window=1' + (sky ? '&sky=' + sky : '') }]
  }) : []
  const results = items.filter(item => {
    const words = [item.title, item.aliases, item.description, item.group].join(' ').toLowerCase()
    return parts.every(word => words.includes(word))
  })
  return scenes.concat(results)
}
