// Coordinates are shared by the illustration and Matter.js (1000 × 562).
const wall = (x, top, width) => ({ x, top, width })
const raft = (x, y, width, tilt = 0) => ({ x, y, width, tilt })
const stop = (name, tip, letter, wind, box, stamps, start, obstacles = {}) => ({
  name, tip, letter, wind,
  box: { x: box[0], y: box[1] },
  stamps: stamps.map(([x, y]) => ({ x, y })),
  start: { angle: start[0], power: start[1] },
  walls: [], rafts: [], ...obstacles
})

export const legs = ['晴日出港', '落日巡航', '星夜归程']
export const route = [
  stop('白帆湾', '第一封已经瞄好，试着投出去吧。', '我在白帆下，接到了今天的第一封信。',
    0, [875, 361], [[366, 263], [645, 250]], [42, 67]),
  stop('风筝岬', '顺风能带信飞远。抬高一点，别太用力。', '抬头看，长尾风筝正绕着信封转圈。',
    3, [849, 315], [[372, 166], [658, 192]], [44, 72]),
  stop('蓝鲸港', '顶着风，试试低一点的弧线。', '邮票上沾着一粒盐。是鲸鱼打的喷嚏吗？',
    -2, [825, 346], [[350, 308], [626, 290]], [51, 60]),
  stop('石阶岛', '别碰到石堤。让信从上方越过去。', '石阶很长。这回，我比海浪先到。',
    1, [900, 380], [[413, 193], [692, 233]], [32, 65], { walls: [wall(582, 260, 96)] }),

  stop('跳跳滩', '橙白浮台会把信弹起。让它轻轻落上去。', '有只小螃蟹看了半天，也想试试蹦床。',
    0, [846, 365], [[358, 296], [645, 321]], [47, 56], { rafts: [raft(522, 424, 184)] }),
  stop('珊瑚礁', '先越过石堤，再借浮台跳到对岸。', '珊瑚邮局回信了，信封里沙沙作响。',
    -1, [822, 319], [[372, 274], [700, 287]], [41, 46],
    { walls: [wall(375, 327, 78)], rafts: [raft(575, 430, 160, -4)] }),
  stop('气球集市', '从热气球下方穿过。斜浮台会把信送高。', '气球吊篮里，大家都在给你招手。',
    2, [875, 315], [[355, 359], [696, 317]], [48, 60],
    { rafts: [raft(517, 435, 172, -8)], balloon: { x: 460, y: 180 } }),
  stop('双子屿', '抛高些，放轻些，试着连跳两次。', '两座小岛说好要一起给你写封回信。',
    2, [879, 320], [[267, 285], [650, 398]], [56, 45],
    { rafts: [raft(387, 451, 135), raft(624, 436, 147, -4)] }),

  stop('月门峡', '逆风会让信慢下来。用力越过两座石堤。', '月亮从石堤间升起，就像一盏小夜灯。',
    -3, [882, 296], [[456, 172], [726, 190]], [48, 60],
    { walls: [wall(413, 246, 94), wall(710, 239, 68)] }),
  stop('萤火渡', '顺风很强。把信高高抛向浮台右端。', '收信时，我正好数到第十只萤火虫。',
    4, [864, 282], [[320, 253], [692, 242]], [53, 48],
    { walls: [wall(682, 341, 65)], rafts: [raft(440, 430, 168, -7)] }),
  stop('三拍浪', '放轻力度，让信踩着三层浪花跳过去。', '扑通，扑通，扑通。海豹也跟着拍起了掌。',
    1, [877, 381], [[256, 289], [710, 395]], [54, 51],
    { rafts: [raft(343, 442, 118), raft(529, 439, 118), raft(725, 435, 123, -1)] }),
  stop('灯塔站', '高抛到第一座浮台，穿过气球与石堤之间。', '灯塔的光转了一圈。欢迎回家，小邮差。',
    1, [862, 322], [[278, 245], [659, 402]], [64, 54],
    { walls: [wall(507, 380, 56)], rafts: [raft(357, 462, 140, 1), raft(655, 440, 150, -4)], balloon: { x: 512, y: 145 } })
]

export const scoreKey = 'shimmer.sea-post.v1'
export function readScores(value) {
  let saved
  try { saved = JSON.parse(value) } catch { /* Corrupted local data is never trusted. */ }
  return route.map((_, index) => {
    const score = Array.isArray(saved) && saved[index]
    return Number.isInteger(score) && score >= 0 && score <= 3 ? score : 0
  })
}
