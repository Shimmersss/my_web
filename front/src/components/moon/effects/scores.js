// Each sequence follows the actual composition of the corresponding cover.
// Stage units are 100 × 150, origin at the top left. No collection or price data lives here.
const scenes = []
function card(label, colors, seconds, ...cues) {
  const palette = colors.split(' ').map(value => '#' + value)
  scenes.push({ label, palette, seconds, cues })
}
const glow = (x, y, radius, phase = 0) => ({ kind: 'glow', x, y, radius, phase })
const light = (x, y, radius, rotation = 0) => ({ kind: 'light', x, y, radius, rotation })
const wave = (x, y, radius, flatten = .24) => ({ kind: 'wave', x, y, radius, flatten })
const mirror = (x, y, width, depth) => ({ kind: 'mirror', x, y, width, depth })
const ring = (x, y, rx, ry, tilt, object = 'star', speed = 1) => ({ kind: 'ring', x, y, rx, ry, tilt, object, speed })
const sky = (object, count, start = 2, end = 98, top = 0, bottom = 150, wind = 0) => ({ kind: 'sky', object, count, start, end, top, bottom, wind })
const trace = (object, path, phase = 0) => ({ kind: 'trace', object, path, phase })
const veil = (object, x, y, spread, height) => ({ kind: 'veil', object, x, y, spread, height })
const fracture = (x, y, endX, endY, phase = 0) => ({ kind: 'fracture', x, y, endX, endY, phase })

// 00 · The Fool. The cliff, whale route, dune, aurora and paper canyon have different flight paths.
card('逐星出发', 'ffdc93 9bd3ff', 8.2,
  trace('meteor', [83, 4, 72, 20, 45, 20, 18, 38]), glow(74, 24, 10), sky('firefly', 18, 7, 90, 68, 147, 14))
card('鲸背云航', 'fff3b8 7cdeff', 10,
  trace('gull', [0, 37, 24, 51, 63, 13, 105, 29]), veil('wind', 48, 63, 110, 26), light(54, 6, 14))
card('驼铃沙痕', 'ffb055 fff1aa', 7.6,
  veil('sand', 42, 116, 117, 28), trace('dust', [22, 134, 49, 113, 91, 114, 77, 64]), glow(77, 36, 15))
card('北境流邮', '75fff2 cc98ff', 9.5,
  veil('aurora', 52, 22, 102, 38), sky('snow', 25, 1, 99, 34, 147, -16), trace('meteor', [13, 27, 30, 12, 68, 9, 87, 3]))
card('折翼渡峡', 'fff2ca ffbb77', 10.8,
  trace('crane', [101, 12, 68, 54, 51, 6, 1, 29]), sky('paper', 13, 2, 97, 8, 136, 35), glow(72, 33, 9))

// 01 · The Magician. Sparks originate from the wand and end on the workbench.
card('引月为火', 'ffc976 fff6cb', 6.8,
  light(25, 16, 12), trace('spark', [25, 18, 7, 74, 82, 56, 71, 103]), ring(52, 103, 25, 5, -4))
card('潮印回流', '96eaff e7ffe9', 8.5,
  mirror(63, 33, 11, 27), trace('water', [68, 128, 99, 97, 45, 109, 61, 78]), wave(61, 82, 14), light(21, 16, 8))
card('琥珀擒纵', 'ffbf57 fff2a2', 8.9,
  ring(29, 30, 21, 21, 2, 'gear'), ring(15, 57, 9, 9, 4, 'gear', -2), ring(66, 111, 14, 14, 3, 'gear', -2), sky('spark', 21, 12, 80, 12, 140))
card('冰丝结晶', 'a7dcff ffffff', 7.5,
  trace('thread', [33, 15, 52, 65, 7, 89, 70, 101]), sky('shard', 17, 12, 94, 71, 146, -5), ring(70, 99, 12, 4, 2, 'flake'))
card('点燃星核', 'f8b779 b0c2ff', 9.8,
  ring(49, 26, 20, 9, -26, 'planet'), ring(51, 78, 42, 13, 0, 'orbit', -1), light(51, 78, 13), trace('spark', [23, 18, 9, 63, 50, 67, 51, 78]))

// 02 · The High Priestess. The book is the light source.
card('帷间月相', 'ffeac5 b5beff', 9,
  veil('moon', 50, 20, 11, 12), trace('glyph', [49, 88, 86, 73, 77, 33, 51, 20]), glow(49, 88, 16))
card('深水密语', '53fff4 93dbff', 10.6,
  veil('rays', 47, 0, 39, 92), sky('bubble', 21, 3, 91, 0, 136, 7), trace('fish', [97, 94, 67, 75, 24, 113, -3, 82]))
card('檐雪凝字', 'deeaff 9fbfff', 9.4,
  sky('flake', 19, 0, 99, 25, 147, 6), veil('mist', 35, 123, 103, 27), glow(52, 91, 12))
card('一砚烟岚', 'ff8473 fbe5ab', 12,
  veil('ink', 25, 69, 53, 68), trace('maple', [6, 61, 72, 40, 26, 92, 90, 114]), wave(34, 66, 21))
card('两界星门', 'b5d4ff fff6d4', 8.8,
  mirror(51, 84, 18, 54), ring(51, 22, 32, 5, 13, 'mirror'), trace('glyph', [86, 126, 66, 85, 94, 48, 87, 5]))

// 03 · The Empress
card('玫瑰初绽', 'ff9e93 ffd98c', 9.7,
  sky('petal', 23, 5, 95, 2, 143, -17), trace('butterfly', [6, 24, 42, 18, 70, 87, 94, 48]), glow(83, 50, 10))
card('珊瑚育珠', 'fe9f84 7dffef', 10,
  sky('bubble', 26, 3, 48, 1, 143, 9), trace('fish', [99, 122, 83, 94, 31, 146, 0, 107]), veil('rays', 31, 0, 58, 68))
card('秋果成诗', 'ffad54 ffdb9d', 11.4,
  sky('maple', 19, 5, 97, 2, 138, 18), light(82, 27, 16, .6), veil('wind', 67, 74, 61, 25))
card('玻璃温室', 'fff6c9 daf8ff', 8.2,
  sky('snow', 16, 0, 30, 4, 79, 1), trace('butterfly', [80, 39, 48, 10, 24, 91, 7, 60]), sky('petal', 9, 59, 95, 5, 150, 1))
card('花园悬瀑', 'ffe192 f8abde', 10.8,
  trace('water', [21, 106, 18, 116, 18, 129, 17, 150]), trace('water', [84, 101, 78, 124, 84, 135, 80, 150], .42), ring(48, 91, 49, 16, -13, 'petal'))

// 04 · The Emperor
card('王杖定星', 'ffd176 94baff', 8.5,
  light(17, 28, 11), trace('thread', [15, 25, 70, 17, 39, 6, 81, 19]), ring(14, 105, 8, 8, 7, 'gear'))
card('地火脉动', 'ff8047 ffcd84', 7.2,
  fracture(17, 149, 50, 118), fracture(85, 144, 57, 117, .2), sky('ember', 34, 5, 91, 74, 146), light(49.5, 13, 9))
card('冷锋如誓', '94d6ff fff8ed', 8.2,
  trace('water', [79, 46, 84, 72, 76, 99, 76, 128]), sky('shard', 21, 1, 91, 88, 146, 4), light(13.5, 17, 8))
card('沙城刻度', 'ffc679 fff2c5', 9,
  veil('sand', 66, 130, 101, 23), trace('glyph', [3, 125, 24, 113, 63, 144, 98, 119]), mirror(79, 40, 10, 18))
card('铁轨环星', 'a9d7ff ffd37a', 11,
  ring(2, 45, 39, 22, -22, 'planet'), ring(2, 45, 46, 27, -22, 'orbit', -1), trace('meteor', [96, 128, 45, 143, 65, 113, 20, 108]))

// 05 · The Hierophant
card('传灯', 'ffd174 fff6bf', 8.2,
  glow(11, 27, 12), glow(88, 27, 12, .4), trace('thread', [14, 79, 52, 106, 52, 104, 86, 79]), sky('spark', 13, 31, 60, 30, 98))
card('彼岸灯语', 'ffa857 9ad6ff', 10,
  veil('beacon', 18, 24, 77, 14), veil('beacon', 84, 24, -75, 12), wave(49, 87, 19, .45))
card('翻卷流沙', 'f1b55d ffe5aa', 9.6,
  trace('paper', [8, 131, 56, 67, 54, 123, 96, 68]), veil('sand', 75, 47, 43, 15), glow(53, 73, 12))
card('萤火共读', 'ddff84 ffc060', 10.5,
  sky('firefly', 39, 0, 99, 8, 146, 4), trace('leaf', [91, 11, 5, 42, 61, 94, 15, 120]), veil('rays', 71, 0, 33, 62))
card('群星连线', '9ebaff fcd58a', 10.8,
  veil('constellation', 46, 28, 65, 39), ring(48, 83, 33, 13, 6, 'planet'), trace('glyph', [28, 87, 41, 48, 66, 105, 82, 63]))

// 06 · The Lovers. Paired lights meet only at the centre of each bridge.
card('双盏共辉', 'ffde95 eee2ff', 8.5,
  glow(38, 56, 11), glow(62, 56, 11, .5), mirror(51, 102, 10, 39), trace('thread', [38, 57, 48, 74, 54, 47, 63, 57]))
card('潮汐相逢', 'ffbb87 ffced2', 9.3,
  wave(51, 114, 32), mirror(51, 92, 17, 51), trace('gull', [4, 14, 47, 7, 71, 47, 94, 20]), sky('petal', 15, 0, 98, 45, 145, 13))
card('雪夜候车', 'ffb564 dbf2ff', 8.4,
  sky('snow', 38, 4, 96, 5, 147, 12), veil('beacon', 50, 81, 29, 38), mirror(50, 85, 8, 43))
card('云间双蝶', 'ffe6b1 ffbec7', 11,
  trace('butterfly', [3, 59, 34, 31, 52, 68, 81, 32]), trace('butterfly', [95, 56, 51, 73, 34, 33, 17, 32], .25), veil('mist', 50, 118, 88, 27))
card('二体星轨', '91caff f5a5fa', 12,
  ring(48, 31, 40, 12, 24, 'planet'), ring(52, 31, 40, 12, -24, 'planet', -1), trace('thread', [17, 20, 45, 12, 52, 56, 85, 22]))

// 07 · The Chariot
card('踏月双蹄', 'ffc979 fff2cb', 6.9,
  veil('spray', 29, 134, 39, 19), veil('spray', 76, 132, 42, 17), ring(50, 64, 13, 13, 0, 'gear', 2))
card('破浪前行', '7ce4fc e6fffc', 7.6,
  veil('spray', 50, 123, 94, 42), trace('water', [22, 112, 5, 85, 10, 62, 2, 26]), mirror(57, 102, 21, 45))
card('赤沙扬尘', 'ff9751 ffd080', 7,
  veil('sand', 56, 130, 113, 44), sky('ember', 28, 5, 96, 50, 147, 17), light(49.5, 63, 10))
card('冰川飞驰', '8cfcff beacff', 8.3,
  veil('aurora', 53, 24, 116, 30), veil('spray', 50, 128, 83, 18), sky('shard', 14, 17, 91, 99, 145, 20))
card('越过星桥', 'ffc292 b6b3ff', 7.8,
  veil('warp', 51, 62, 102, 134), trace('meteor', [97, 3, 79, 36, 63, 27, 8, 21]), glow(51, 62, 15))

// 08 · Strength
card('狮心呼吸', 'ffe487 f5c893', 9,
  glow(54, 74, 11), veil('breath', 69, 95, 19, 12), trace('butterfly', [7, 127, 54, 140, 81, 100, 90, 122]))
card('林中细雨', '8fffc5 c5ffff', 11,
  sky('rain', 51, 5, 94, 8, 142, -12), wave(62, 137, 20), glow(54, 75, 10))
card('雪地暖息', 'ffbb75 dcefff', 8.6,
  veil('breath', 59, 96, 22, 12), sky('snow', 23, 2, 53, 1, 91, 8), glow(81, 26, 12))
card('虹窗散彩', 'ffc2dc 7cfbff', 8.8,
  veil('prism', 71, 6, 58, 117), trace('petal', [84, 22, 29, 41, 99, 74, 75, 110]), wave(22, 128, 14))
card('星兽安眠', 'b095fc ffca88', 10,
  veil('constellation', 51, 30, 79, 50), trace('meteor', [77, 0, 54, 21, 66, 26, 13, 42]), veil('breath', 71, 87, 20, 9))

// 09 · The Hermit
card('长夜引路', 'ffbd6c fdf5b5', 9.5,
  glow(55, 61, 12), trace('firefly', [55, 61, 78, 33, 49, 54, 76, 29]), sky('firefly', 18, 18, 91, 83, 147, 8))
card('雾港灯影', 'ffb95a 9fcbea', 11,
  veil('mist', 44, 63, 112, 69), mirror(52, 97, 12, 42), veil('beacon', 53, 81, -46, 15))
card('沙丘星径', 'ffbe6a fff5c8', 10,
  trace('dust', [2, 131, 41, 87, 74, 95, 78, 77]), veil('sand', 47, 128, 118, 23), glow(49, 79, 10))
card('逆风守焰', 'ffc16e cae8ff', 9.3,
  sky('snow', 38, 1, 98, 1, 149, -49), light(58, 55, 9), trace('spark', [58, 55, 44, 44, 33, 67, 12, 48]))
card('夜读星阶', '81aeff ffd87b', 11,
  trace('glyph', [38, 147, 76, 81, 22, 55, 26, 24]), veil('constellation', 62, 26, 57, 40), glow(52, 65, 10))

// 10 · Wheel of Fortune. Each dial has its own hub, circumference and escapement.
card('四季巡游', 'ffcd76 ffe8a8', 13.6,
  ring(50, 48, 29, 29, 0, 'season'), ring(50, 48, 20, 20, 0, 'gear', -1), mirror(50, 92, 8, 23))
card('月潮涨落', 'a9eaff ffe6ad', 12,
  ring(50, 44, 32, 32, 0, 'drop'), wave(50, 109, 36), mirror(50, 88, 10, 37), glow(50, 44, 10))
card('琥珀齿轮', 'ffc363 fff6af', 14,
  ring(50, 45, 29, 29, 0, 'gear'), ring(50, 45, 18, 18, 0, 'gear', -2), sky('leaf', 13, 6, 93, 8, 145, -17))
card('冰火轮转', '8bdeff ff7e43', 10.4,
  ring(50, 55, 31, 31, 0, 'solstice'), sky('flake', 13, 3, 42, 70, 149, 9), sky('ember', 23, 61, 94, 57, 150))
card('轨道回归', 'ffc677 b4baff', 11.5,
  ring(50, 67, 33, 33, 0, 'planet'), ring(50, 67, 47, 13, -46, 'orbit', -2), light(50, 67, 15))

// 11 · Justice
card('一线平衡', 'ffe8a2 ecc87f', 8.6,
  veil('balance', 18, 62, 21, 10), trace('thread', [80, 117, 75, 98, 83, 75, 81, 54]), glow(19, 41, 8))
card('水镜微衡', '8be8ff fff5d3', 9.4,
  veil('balance', 25, 62, 21, 9), mirror(52, 124, 24, 22), wave(49, 136, 33))
card('霜雪天秤', 'c6edff ffffff', 10.4,
  sky('snow', 27, 5, 96, 0, 129, 9), light(86, 40, 9), trace('flake', [73, 12, 45, 11, 41, 61, 12, 65]))
card('玉阶朱印', 'ff9c75 fff1ba', 9.8,
  ring(50, 64, 7, 7, 0, 'seal'), veil('balance', 26, 64, 21, 4), sky('maple', 9, 60, 99, 21, 148, 4))
card('星轨裁量', 'a1c8ff ffd879', 9,
  ring(50, 134, 26, 7, 0, 'orbit'), trace('spark', [12, 57, 37, 78, 57, 30, 82, 39]), light(82, 39, 10))

// 12 · The Hanged Man. Updrafts climb from the reflection into the branches.
card('逆生花雨', 'ffb8cc ffe4b6', 9.7,
  sky('petal', 22, 3, 98, 144, 2, -15), wave(50, 119, 25), glow(75, 33, 13))
card('倒映春潮', 'ffadbc a2eaff', 11,
  mirror(72, 86, 15, 54), trace('petal', [3, 24, 60, 68, 25, 91, 83, 122]), wave(71, 124, 24))
card('冰湖逆雪', 'c8ecff ffecd8', 12.2,
  sky('flake', 20, 0, 97, 141, 7, 2), mirror(26, 88, 11, 44), fracture(23, 141, 60, 104))
card('折纸换位', 'ffd5aa ff7862', 10.8,
  trace('crane', [13, 127, 92, 120, 24, 49, 89, 29]), veil('ink', 22, 87, 37, 70), mirror(67, 104, 16, 32))
card('悬园失重', 'dcff97 e4a6ff', 12.5,
  ring(50, 78, 42, 26, -54, 'leaf', -1), sky('bubble', 11, 4, 95, 5, 140, -2), wave(50, 124, 38))

// 13 · Death. Trace the arch, never obscure the stag's face.
card('鹿过月门', 'fbdf92 ffffea', 10.5,
  trace('thread', [15, 107, 8, 7, 91, 7, 86, 99]), glow(67, 31, 12), sky('seed', 18, 10, 97, 30, 146, 16))
card('霜尽新芽', 'c2eeff dbff8f', 12,
  sky('snow', 21, 0, 44, 0, 121, -10), sky('leaf', 13, 64, 96, 126, 18, -6), light(76, 62, 9))
card('燃尽重生', 'ff9a53 e8ffae', 11,
  veil('ash', 31, 104, 57, 89), trace('leaf', [39, 140, 63, 79, 56, 63, 86, 20]), glow(68, 53, 11))
card('海门潮生', 'ffc9a3 7bf4f0', 9.7,
  sky('bubble', 19, 3, 96, 9, 146, -13), trace('fish', [91, 108, 67, 147, 45, 98, 4, 129]), light(70, 56, 10))
card('碎星生角', 'd4c3ff ffe790', 12.8,
  veil('constellation', 48, 39, 55, 44), trace('meteor', [5, 4, 51, 21, 54, 47, 49, 53]), glow(49, 53, 10), sky('spark', 16, 8, 97, 66, 142))

// 14 · Temperance. Streams land inside the painted bowls.
card('银泉入杯', 'a7dbff ffe5ae', 7.7,
  trace('water', [52, 34, 59, 37, 62, 46, 64, 57]), wave(64, 56, 7), mirror(53, 116, 28, 24))
card('暖泉蒸雾', 'ffd7a2 b9edff', 9.2,
  trace('water', [44, 30, 55, 32, 59, 39, 61, 51]), veil('mist', 51, 118, 87, 38), sky('snow', 13, 2, 91, 0, 102, 9))
card('绿洲融金', 'ffdb73 87ffe6', 8,
  trace('water', [52, 46, 64, 42, 68, 52, 68, 60]), veil('sand', 17, 55, 41, 21), wave(52, 126, 36))
card('雨露同流', 'b2ffbb 9defff', 9.4,
  trace('water', [47, 32, 56, 34, 65, 42, 64, 51]), sky('rain', 29, 65, 95, 9, 104, -5), veil('spray', 56, 128, 24, 8))
card('星杯共振', 'ffcf90 bf9aff', 10,
  trace('water', [51, 34, 61, 36, 66, 45, 67, 53]), ring(49, 126, 44, 12, 0, 'planet'), trace('glyph', [45, 123, 97, 103, 106, 39, 68, 54]))

// 15 · The Devil. Loops of red silk follow, knot, then fall away.
card('红绳结', 'fc515e ffcf8e', 8.1,
  trace('silk', [40, 64, 8, 75, 74, 117, 65, 63]), veil('moon', 48, 27, 7, 9), glow(58, 81, 9))
card('幕间火种', 'ff414d ffaf6d', 8.6,
  trace('silk', [36, 42, 48, 96, 82, 102, 59, 45]), veil('rays', 50, 0, 31, 132), sky('ember', 25, 31, 70, 45, 142))
card('折光缚影', 'ad8bff ff5849', 11,
  trace('silk', [42, 59, 53, 98, 58, 91, 61, 51]), veil('prism', 10, 12, 72, 108), mirror(48, 120, 38, 24))
card('夜宴落红', 'ff536d ffd07b', 10.4,
  trace('silk', [35, 45, 68, 49, 40, 95, 60, 65]), sky('rose', 28, 5, 97, 7, 142, 18), glow(52, 125, 12))
card('霓虹出口', 'fe5aa5 76c8ff', 7.8,
  trace('silk', [43, 56, 76, 82, 44, 115, 60, 130]), veil('warp', 49, 53, 83, 125), wave(52, 133, 34))

// 16 · The Tower. A short travelling fracture, no full-screen flash.
card('塔心裂焰', 'ffb152 fff7bb', 9.4,
  fracture(64, 2, 71, 50), veil('ash', 68, 27, 41, 46), glow(65, 28, 16))
card('惊潮裂光', 'ffcb81 98e6ff', 8.8,
  fracture(42, 0, 69, 27), veil('beacon', 69, 20, -78, 15), veil('spray', 58, 113, 53, 25))
card('碎冰坠星', 'abf4ff ffdc97', 10.2,
  fracture(63, 1, 36, 50), fracture(39, 23, 49, 67, .12), sky('shard', 30, 19, 74, 6, 88, 17))
card('金砂重筑', 'ff9236 ffce63', 10.8,
  sky('stone', 16, 56, 92, 82, 2, -17), veil('sand', 50, 122, 105, 29), glow(69, 21, 15))
card('天穹自愈', 'a7cbff ffde81', 11.3,
  ring(69, 28, 21, 6, -28, 'shard', -2), trace('thread', [16, 129, 89, 111, 45, 64, 71, 18]), wave(29, 131, 19))

// 17 · The Star
card('星泉双瀑', 'fff1a2 95e6ff', 8,
  light(50, 24, 16), trace('water', [17, 79, 10, 78, 13, 102, 10, 113]), trace('water', [83, 84, 91, 84, 90, 91, 93, 98], .4), wave(14, 115, 15))
card('珊瑚微光', 'ffbdad 80f9fa', 10.6,
  trace('water', [12, 74, 6, 78, 9, 92, 8, 108]), sky('bubble', 17, 11, 91, 78, 142, 3), ring(51, 111, 34, 14, 4, 'fish'))
card('初融星屑', '99d6ff ffe4b8', 9,
  trace('meteor', [84, 0, 65, 8, 63, 22, 46, 24]), sky('flake', 13, 7, 88, 2, 87, -16), wave(16, 96, 23), mirror(38, 94, 29, 41))
card('星照花开', 'e9ff91 ffe399', 11.2,
  light(48, 20, 19, .44), trace('butterfly', [4, 95, 53, 160, 58, 58, 98, 110]), sky('seed', 22, 6, 98, 77, 149, 23))
card('双泉星云', 'd8a7ff a1fff0', 10.2,
  ring(50, 26, 16, 16, 0, 'orbit'), wave(20, 114, 18), wave(79, 114, 18), trace('spark', [19, 117, 38, 121, 61, 91, 84, 112]))

// 18 · The Moon
card('银弧照水', 'ffdc91 abcfff', 10,
  veil('moon', 50, 26, 19, 19), mirror(49, 80, 14, 44), wave(50, 123, 25), sky('firefly', 13, 4, 97, 68, 146))
card('幻月潜流', '6eeaff c0a6ff', 12.6,
  veil('rays', 51, 0, 60, 93), sky('bubble', 30, 5, 96, 13, 149, 6), ring(50, 71, 28, 35, 25, 'fish', -1), glow(48, 77, 17))
card('赤月余烬', 'ff5a30 ffad52', 10.3,
  veil('moon', 62, 23, 19, 20), veil('sand', 47, 85, 110, 42), sky('ember', 37, 0, 97, 1, 148, -13))
card('月宫发条', 'ffde92 a9d8ff', 13.5,
  ring(58, 34, 19, 19, 0, 'gear'), ring(72, 55, 8, 8, 0, 'gear', -2), ring(55, 36, 29, 10, -51, 'planet'), light(35, 82, 9))
card('梦境折返', 'db94ff 8ce6ff', 12.4,
  veil('aurora', 52, 54, 88, 31), trace('butterfly', [33, 66, 74, 86, 30, 6, 67, 30]), ring(42, 32, 19, 10, 35, 'orbit'), mirror(57, 96, 22, 41))

// 19 · The Sun
card('向阳而行', 'ffbb34 fff0a2', 9.7,
  light(63, 88, 16), sky('seed', 29, 3, 95, 82, 144, 14), trace('butterfly', [92, 82, 71, 16, 25, 125, 5, 99]))
card('曙光花海', 'ffdf6e 97f5ff', 8.4,
  light(22, 13, 22), mirror(80, 62, 16, 36), veil('wind', 28, 119, 73, 25), sky('petal', 13, 5, 74, 58, 142, 35))
card('金光融雪', 'ffbd61 ffffff', 9.5,
  light(81, 17, 20), veil('rays', 78, 9, 42, 87), sky('shard', 14, 10, 98, 55, 145, -4), glow(64, 121, 12))
card('麦浪嘉年', 'ffb042 ffee9f', 8.5,
  veil('wind', 63, 84, 89, 30), sky('leaf', 19, 3, 97, 19, 139, 48), veil('spray', 40, 116, 40, 13))
card('云端日冕', 'ffcf54 fff2bc', 11.8,
  light(52, 13, 20), ring(52, 13, 15, 15, 0, 'orbit'), trace('gull', [-5, 23, 37, 44, 70, 42, 104, 26]), veil('mist', 51, 132, 114, 33))

// 20 · Judgement. Propagating waves leave the end of each trumpet.
card('金号初鸣', 'ffd484 ffeec8', 9.7,
  wave(69, 42, 29, .87), sky('feather', 12, 7, 96, 2, 146, -24), mirror(60, 84, 12, 34))
card('向海而歌', 'ffe398 97eaff', 10.2,
  wave(67, 22, 27, .77), veil('spray', 52, 105, 89, 19), trace('gull', [7, 43, 32, 51, 73, 62, 95, 39]), light(51, 59, 15))
card('雪谷回声', 'b5e2ff fff3cf', 10.8,
  wave(51, 27, 28, .81), wave(74, 61, 17, .65), sky('snow', 37, 4, 99, 12, 148, -23), trace('feather', [41, 20, 5, 77, 95, 84, 11, 120]))
card('曙色漫城', 'ffaf49 ffe198', 11.4,
  wave(46, 29, 24, .86), veil('rays', 21, 52, 42, 86), light(21, 53, 14), sky('ember', 16, 17, 89, 34, 145, -12))
card('群星和声', 'c4a9ff ffdb98', 13,
  wave(38, 29, 20, .75), ring(50, 68, 38, 12, -11, 'orbit'), veil('constellation', 50, 83, 75, 39), trace('spark', [50, 116, 92, 88, 15, 74, 52, 64]))

// 21 · The World. Different orbital planes distinguish the two midnight wreaths.
card('万物闭环', 'ffda89 ffffff', 14.8,
  ring(50, 68, 35, 43, 0, 'star'), mirror(49, 98, 12, 46), light(50, 16, 12))
card('潮汐圆舞', '6cfde8 ffcb97', 12.3,
  ring(50, 68, 36, 48, 1, 'fish'), sky('bubble', 19, 6, 97, 1, 146, 8), trace('water', [12, 63, 1, 84, 44, 139, 97, 78]))
card('四时锦环', 'ffa876 c6ffb8', 15.8,
  ring(50, 67, 34, 48, 0, 'season'), sky('maple', 11, 54, 97, 12, 144, 19), sky('petal', 12, 3, 44, 119, 0, -17))
card('虹彩花窗', 'edb0ff bdefff', 12,
  ring(50, 68, 33, 49, 0, 'shard'), veil('prism', 49, 3, 55, 107), trace('butterfly', [19, 106, 38, 59, 86, 112, 71, 39]))
card('群星归位', 'a7c6ff ffc072', 15,
  ring(50, 68, 36, 46, 0, 'planet', -1), ring(50, 68, 47, 17, -30, 'orbit', 2), veil('constellation', 53, 75, 76, 82), wave(50, 127, 34))

export const scores = new Map(scenes.map((scene, index) => [
  'major-' + String(Math.floor(index / 5)).padStart(2, '0') + '-theme-0' + (index % 5 + 1),
  { ...scene, seed: (index + 1) * 31 }
]))
