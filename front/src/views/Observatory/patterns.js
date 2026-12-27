// HIP identifiers tie the names and line segments to the same measured points.
// Names and seasonal asterisms cross-checked against Hong Kong Space Museum:
// https://hk.space.museum/sc/web/spm/resources/observation-skills.html
// https://hk.space.museum/sc/web/spm/resources/teachers-corner/constellations-and-myths/glossary-of-bright-stars.html
export const starNames = {
  32349: '天狼星', 30438: '老人星', 69673: '大角星', 71683: '南门二 A', 91262: '织女星',
  24608: '五车二', 24436: '参宿七', 37279: '南河三', 7588: '水委一', 27989: '参宿四',
  68702: '马腹一', 97649: '牛郎星', 21421: '毕宿五', 65474: '角宿一', 80763: '心宿二',
  37826: '北河三', 113368: '北落师门', 102098: '天津四', 49669: '轩辕十四', 36850: '北河二',
  25336: '参宿五', 26311: '参宿二', 26727: '参宿一', 25930: '参宿三', 27366: '参宿六',
  11767: '北极星', 57632: '五帝座一', 54061: '天枢', 53910: '天璇', 58001: '天玑',
  59774: '天权', 62956: '玉衡', 65378: '开阳', 67301: '摇光', 746: '王良一',
  3179: '王良四', 4427: '策', 6686: '阁道三', 8886: '阁道二', 113963: '室宿一',
  113881: '室宿二', 677: '壁宿二', 1067: '壁宿一', 61084: '十字架一', 60718: '十字架二',
  62434: '十字架三', 59747: '十字架四'
}

// Each tour uses a real snapshot with its entire figure above the horizon.
// The task sequence is separate from the figure's edges (forks and closures).
export const patterns = [
  {
    key: 'winter', title: '冬季大三角', night: '02-05', city: '厦门',
    members: [32349, 37279, 27989], paths: [[0, 1, 2, 0]],
    note: '从天狼星、南河三望向偏红的参宿四，三颗星各在不同的星座。'
  },
  {
    key: 'spring', title: '春季大三角', night: '05-10', city: '上海',
    members: [69673, 65474, 57632], paths: [[0, 1, 2, 0]],
    note: '从斗柄向外沿弧线看，先遇见大角星，再遇见角宿一。'
  },
  {
    key: 'summer', title: '夏季大三角', night: '08-12', city: '青岛',
    members: [91262, 97649, 102098], paths: [[0, 1, 2, 0]],
    note: '织女星与牛郎星隔着银河相望，天津四在天鹅座的尾端。'
  },
  {
    key: 'autumn', title: '秋季四边形', night: '11-06', city: '成都',
    members: [113963, 113881, 677, 1067], paths: [[0, 1, 2, 3, 0]],
    note: '四个角中有三个属于飞马座，另一个角壁宿二属于仙女座。'
  },
  {
    key: 'cross', title: '南十字', night: '05-20', city: '珀斯',
    members: [61084, 60718, 62434, 59747], paths: [[0, 1], [2, 3]],
    note: '南半球的夜空中，两条长短不同的线相交。最长的一笔，从十字架一到十字架二。'
  },
  {
    key: 'queen', title: '仙后座 W', night: '11-15', city: '北京',
    members: [746, 3179, 4427, 6686, 8886], paths: [[0, 1, 2, 3, 4]],
    note: '仙后座的五颗星描出一道折线。随着夜空转动，有时像 W，有时像 M。'
  },
  {
    key: 'hexagon', title: '冬季六边形', night: '02-10', city: '香港',
    members: [24436, 32349, 37279, 37826, 24608, 21421], paths: [[0, 1, 2, 3, 4, 5, 0]],
    note: '六颗亮星围成一个大环。天狼星和南河三也在冬季大三角上。'
  },
  {
    key: 'dipper', title: '北斗七星', night: '04-20', city: '北京',
    members: [54061, 53910, 58001, 59774, 62956, 65378, 67301],
    paths: [[0, 1, 2, 3, 0], [3, 4, 5, 6]],
    note: '天枢到天权围出斗身，接上玉衡、开阳和摇光，便有了弯弯的斗柄。'
  }
]

export function edgesOf(pattern, count = pattern.members.length) {
  const edges = []
  for (const path of pattern.paths) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]
      const b = path[i]
      if (a < count && b < count) edges.push([pattern.members[a], pattern.members[b]])
    }
  }
  return edges
}

export const stampKey = key => 'shimmer.sky.stamp.v1.' + key
