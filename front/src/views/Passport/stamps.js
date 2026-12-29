// All six dies use the same 240-unit square. Paper is part of the cutout,
// so the stamp can be printed over an illustration or a dark page unchanged.
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('')
const group = (transform, art) => '<g transform="' + transform + '">' + art + '</g>'
const rotate = (angle, art, x = 120, y = 120) => group('rotate(' + angle + ' ' + x + ' ' + y + ')', art)
const scale = (size, art) => group('translate(120 120) scale(' + size + ') translate(-120 -120)', art)

function die(color, earned) {
  const paper = earned ? '#fff5db' : '#f5f3ed'
  const edge = earned ? color : '#a4a7a2'
  const solid = earned ? color : '#d7d9d4'
  const trim = earned ? '#dacaa9' : '#d4d4cd'
  const path = (d, fill, stroke = 'none', width = 0) =>
    '<path d="' + d + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + width + '"/>'
  const line = (d, w = 2.6) => path(d, 'none', edge, w)
  const light = (d, w = 2.6) => path(d, 'none', paper, w)
  const ink = (d, w = 1.6) => path(d, solid, edge, w)
  const blank = (d, w = 3.5) => path(d, paper, edge, w)
  const cut = d => path(d, paper)
  const disk = (x, y, r, fill = edge, w = 0) =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '" stroke="' + edge + '" stroke-width="' + w + '"/>'
  const star = (x, y, size, reverse = false) => group('translate(' + x + ' ' + y + ') scale(' + size / 10 + ')',
    path('M0-11Q1-1 9 0Q1 1 0 11Q-1 1-9 0Q-1-1 0-11Z', reverse ? paper : edge))
  const base = d => path(d, paper, trim, 1.4)
  const rim = d => base(d) + scale(.927, line(d, 5.4)) + scale(.862, line(d, 2.1))
  return { paper, edge, solid, base, rim, line, light, ink, blank, cut, disk, star }
}

function arrival({ rim, ink, blank, cut, line, light, star, disk, paper }) {
  const surround = rim('M12 98C12 43 65 7 120 7S228 43 228 98V107A13 13 0 0 0 228 133V215Q228 232 211 232H29Q12 232 12 215V133A13 13 0 0 0 12 107Z') +
    star(43, 202, 6) + star(197, 202, 6)
  const coast = line('M191 106H201M193 115H196M193 133H200M193 141H197M193 149H204M182 157H197', 2.6) +
    ink('M190 74Q193 81 200 88H190ZM187 78 181 88H187ZM181 92H201L197 96H186Z') +
    line('M148 56Q155 54 159 61Q164 53 172 53M173 65Q179 63 182 69Q187 63 191 65', 2.8)
  const platform = ink('M34 149H69L74 161H34ZM38 76 52 61H78L67 76Z') +
    line('M41 79V147M70 79V149M42 87 52 77M60 77 69 86M34 168H60M34 175H53M34 182H46', 3.2) +
    line('M56 73V87', 3) + disk(56, 99, 10, paper, 3) + line('M56 93V100L61 103', 2.5) +
    line('M50 142V122H63V142M50 128H63', 2.4)
  const rails = line('M92 167 45 193M153 165 195 193', 3.4) +
    line('M80 177H163M72 187H171M58 201H182', 4.3) +
    blank('M99 165 65 205H75L105 165ZM139 165 169 205H180L145 165Z', 3.1)
  const train = ink('M138 66Q163 70 187 105V151L145 168Z', 3) +
    cut('M167 90 176 100V118L167 120ZM180 105 184 110V117L180 118Z') +
    light('M161 132 185 124M164 154 182 146', 3) + light('M161 88V151', 8) +
    line('M92 42H134M112 42 98 53 114 64 129 53 116 42M94 61H137', 3.4) +
    blank('M85 149H153V167L148 174H90L85 167Z', 4) +
    ink('M85 165H97V177H85ZM142 165H154V177H142Z') +
    blank('M76 91Q76 65 96 65H139Q161 65 161 91V153Q161 166 149 166H88Q76 166 76 153Z', 4.2) +
    ink('M81 92Q81 70 98 70H138Q156 70 156 92V119H81Z') +
    cut('M85 93Q85 89 90 89H115V114H85ZM122 89H146Q151 89 151 94V114H122Z') +
    disk(118, 79, 5.6, paper) +
    light('M91 80H106M130 80H145', 2.6) +
    line('M87 111 96 105M148 111 139 105', 2.4) +
    ink('M78 127 118 136 159 127V153Q159 164 149 164H89Q78 164 78 153Z') +
    disk(91, 146, 6.5, paper) + disk(146, 146, 6.5, paper) +
    disk(118, 137, 13, paper, 2.9) + star(118, 137, 9) +
    light('M106 157H131', 2.5) + ink('M111 162H125V174H111Z')
  return surround + coast + platform + rails + train
}

function perforations() {
  let d = 'M10 10'
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const gap = 'l' + x * 5 + ' ' + y * 5
    d += (gap + 'a5 5 0 0 0 ' + x * 10 + ' ' + y * 10 + gap).repeat(11)
  }
  return d + 'Z'
}

function post({ base, ink, blank, line, light, disk, star, paper }) {
  const surround = base(perforations()) +
    line('M31 22H209L218 31V209L209 218H31L22 209V31Z', 4.6) +
    line('M34 29H206L211 34V206L206 211H34L29 206V34Z', 1.9) +
    repeat(4, i => rotate(i * 90, star(41, 41, 6.7))) +
    line('M35 144H47M174 146H205M188 153H205M37 185H52M183 185H204', 3.2) +
    star(39, 82, 7) + star(200, 90, 7)
  const scarf = ink('M77 133Q60 138 36 161L54 158 53 174Q69 164 80 150L69 184H174L159 128Z', 3) +
    light('M50 157L67 145M82 150Q98 165 156 150', 3)
  const head = blank('M53 85Q42 48 52 53L79 71Q115 59 147 70L177 48Q184 44 182 85C213 135 166 158 119 156C68 158 29 127 53 85Z', 5) +
    ink('M52 62 71 76 58 82ZM172 59 157 76 176 83Z') +
    ink('M51 109Q45 86 77 72Q118 56 165 77Q189 85 187 109L165 104Q144 97 131 89L122 79 110 91Q98 102 77 105Z', 1) +
    light('M65 90l13 5M171 89l-12 5M98 77l-3 9M144 76l3 9', 3.5) +
    disk(93, 112, 7.7) + disk(147, 112, 7.7) +
    disk(95, 109, 2.2, paper) + disk(149, 109, 2.2, paper) +
    ink('M114 119Q120 116 126 119L120 125Z') +
    line('M107 128Q114 135 120 125Q126 135 133 128', 3.8) +
    line('M72 116 36 109M70 123 35 124M74 130 49 137M168 116 203 109M170 123 205 124M166 130 191 137', 3) +
    line('M78 124l-3 6M84 124l-3 6M156 124l3 6M162 124l3 6', 2)
  const cap = rotate(-7,
    blank('M72 72Q38 48 88 39Q126 30 155 49Q166 57 152 74Z', 4) +
    ink('M66 63Q105 54 157 63L154 77Q110 70 70 78Z', 2) +
    light('M72 69Q109 61 153 68', 2.5) +
    light('M69 78 89 83Q159 95 171 78', 6) +
    ink('M69 78Q116 68 171 78Q159 95 89 83Z', 2) +
    blank('M97 43H122V59H97Z', 2.4) +
    line('M98 45 109 53 121 45', 2.3), 110, 66)
  const mail = rotate(-6,
    blank('M71 146H166Q171 146 171 151V193Q171 197 166 197H71Q66 197 66 192V151Q66 146 71 146Z', 4.6) +
    line('M67 195 107 166M170 195 132 166', 2.8) +
    blank('M68 149 118 177 169 149', 3.9) +
    ink('M118 169C107 157 97 174 118 184C139 174 129 157 118 169Z'), 118, 172)
  const paws = blank('M56 166C53 147 83 144 86 163C89 178 61 181 56 166ZM156 161C155 143 184 143 185 160C186 176 156 177 156 161Z', 4.2) +
    line('M66 173l-1-7M75 173l-1-7M167 170v-7M176 169v-7', 2.5)
  return surround + scarf + head + cap + mail + paws
}

function puzzle({ paper, solid, line, light, ink, blank, disk, star }) {
  const lace = star(120, 20, 4) + line('M133 21h.1M146 23h.1M158 27.6h.1M170 33.4h.1M181 40.7h.1', 3)
  const surround = disk(120, 120, 114, paper, 1.5) + disk(120, 120, 106, 'none', 5.2) +
    disk(120, 120, 95, 'none', 2.2) + repeat(8, i => rotate(i * 45, lace))
  const coast = disk(163, 70, 15.5, solid, 1.6) +
    repeat(8, i => rotate(i * 30 - 60, line('M163 50V46', 2.5), 163, 70)) +
    line('M66 60Q74 55 82 63Q86 53 97 54M99 42Q106 41 110 48Q114 41 120 41', 3.1) +
    line('M36 117H161M36 123H173M47 164H103M56 171H100M77 189H153M96 196H150M175 111H200M187 119H204', 2.7) +
    ink('M32 129Q48 124 72 130L109 123Q132 120 154 127Q170 127 181 135L176 144L141 151Q80 162 39 150Z') +
    light('M48 146H77M54 139H96M85 148H119', 2.4) +
    line('M61 179Q70 174 80 179T99 179T118 179', 3.8)
  const roof = 'M56 103 88 66 137 71 160 94 122 106 91 77 62 106Z'
  const home = ink('M45 102 54 90 50 90 59 76 65 91 62 91 71 102 66 102 76 117 62 116V136H56V116L38 117 50 102Z') +
    light(roof, 8) +
    blank('M63 101 91 72 122 100V139H63Z', 4) +
    blank('M121 101L155 94V135L121 140Z', 3.6) +
    ink('M124 59H135V86H124ZM121 57H138V62H121Z') + ink(roof, 3) +
    light('M96 72 124 100 149 93M114 77 134 96M126 79 145 94', 2.3) +
    disk(91, 97, 6, paper, 3.5) +
    ink('M82 139V119Q91 107 100 119V139Z') +
    disk(95, 129, 1.55, paper) +
    line('M70 115V126M111 115V126', 3.3) + light('M72 143H104M78 148H99', 2.2)
  const tile = 'M120 119H140C148 119 135 100 152 100C169 100 156 119 164 119H183V141C183 149 202 136 202 154C202 171 183 158 183 166V179H164C154 179 169 161 152 161C135 161 150 179 140 179H120V159C120 151 139 164 139 146C139 129 120 143 120 135Z'
  const piece = group('translate(-3 1)', rotate(10,
    light(tile, 13) + ink(tile, 2.5) + star(157, 140, 11, true) + star(169, 152, 5, true), 155, 146))
  return surround + coast + home + piece
}

function sky({ rim, ink, blank, cut, line, light, star, disk, paper }) {
  const surround = rim('M51 7H189L233 51V189L189 233H51L7 189V51Z') +
    repeat(4, i => rotate(i * 90, star(48, 48, 8) + line('M29 64 39 54M54 39 64 29', 2))) +
    line('M73 201H99M141 201H167', 3) + star(120, 201, 9) + disk(105, 201, 1.8) + disk(135, 201, 1.8)
  const sky = ink('M32 126C31 72 70 32 120 32C171 32 209 72 208 126L208 143Q185 115 161 126Q139 135 119 132Q86 121 69 137Q51 126 32 149Z', 2) +
    cut('M88 56C54 61 55 103 82 105Q100 107 108 88C84 99 69 72 88 56Z') +
    light('M107 43Q156 29 188 85M138 49Q167 57 178 82M149 62 158 68', 2) +
    light('M111 57Q89 69 118 78Q132 80 135 70M125 49l5 1M46 117l8-13M186 105l9 12', 1.8) +
    star(120, 66, 10, true) + star(57, 98, 5, true) + star(47, 126, 5, true) +
    star(184, 94, 5, true) +
    disk(97, 52, 2, paper) + disk(135, 62, 2, paper) + disk(73, 115, 1.8, paper)
  const ground = ink('M31 159 49 137 60 145 76 134 95 151 118 155 145 143 156 148 181 128 209 152V166H31Z') +
    cut('M39 157 49 142 60 152 51 149ZM158 154 181 133 198 150 181 142 176 151 172 146Z') +
    line('M40 173H87M146 173H199M51 181H75M159 181H190M66 189H172', 3.2)
  const legs = 'M87 188 116 124 146 188M116 126V187'
  const scope = light(legs, 12) + line(legs, 6.4) +
    rotate(-27,
      blank('M57 109H83V121H57Z', 3) +
      blank('M74 102H147V128H74Z', 4) +
      blank('M133 97H175V133H133Z', 4) +
      blank('M170 93H183V137H170Z', 3.4) +
      line('M83 104V126M119 105V125M127 105V125M139 101V130', 3.2) +
      ink('M88 119H114V124H88ZM143 120H165V128H143Z') +
      line('M57 106V124', 4.6), 116, 114) +
    disk(116, 129, 11.5, paper, 3.8) + disk(116, 129, 4.9)
  return surround + sky + ground + scope
}

function chess({ rim, ink, blank, cut, line, light, star }) {
  const surround = rim('M120 5 220 62V178L120 235 20 178V62Z') +
    star(120, 36, 9) + star(103, 42, 4) + star(137, 42, 4) +
    line('M87 193 120 211 153 193', 2.2)
  const leaf = ink('M59 142Q38 122 52 91Q53 110 60 112Q51 99 61 82Q66 104 59 112L58 123Q62 110 70 108Q70 121 59 128L63 139Z') +
    ink('M48 123Q40 110 44 104Q52 108 53 123ZM51 135Q40 134 40 121Q50 124 54 134Z') +
    light('M60 139Q49 119 56 102M54 117 46 111M55 126 48 122', 1.9)
  const board = blank('M39 157 120 119 201 157V164L120 203 39 164Z', 3.4) +
    blank('M39 157 120 119 201 157 120 195Z', 2.6) +
    group('matrix(10.125 4.75 -10.125 4.75 120 119)', ink(repeat(64, i => {
      const row = Math.floor(i / 8)
      const col = i % 8
      return (row + col) % 2 ? '' : 'M' + col + ' ' + row + 'h1v1h-1Z'
    }), .05))
  const horse = 'M78 146Q82 127 100 113Q112 102 111 93L98 100 87 115Q80 122 67 108L69 96 93 67 90 50Q104 52 110 63L127 49 129 63Q159 66 175 100L162 96Q176 109 176 128L164 121 170 146Z'
  const knight = light(horse, 12) + ink(horse, 3) +
    cut('M128 68Q165 86 152 137L164 140Q173 82 128 68Z') +
    light('M123 74Q148 94 140 132M95 130Q117 112 118 96M75 102l6 4', 3.3) +
    cut('M100 64 96 56 106 64ZM115 65 123 57 123 65ZM94 81Q98 74 106 77Q101 84 94 81Z') +
    blank('M78 139H162Q169 140 167 149L169 153Q176 158 168 163H72Q64 159 72 153L74 149Q72 140 78 139Z', 3.7) +
    ink('M74 151H166L171 160H70Z', 2) + light('M80 155H162', 2.1)
  return surround + leaf + group('translate(240 0) scale(-1 1)', leaf) + board + knight
}

function petals() {
  const point = (n, r) => {
    const a = Math.PI * n / 14
    return Math.round(120 + Math.sin(a) * r) + ' ' + Math.round(120 - Math.cos(a) * r)
  }
  return 'M' + point(-1, 105) + repeat(14, i => 'Q' + point(2 * i, 128) + ' ' + point(2 * i + 1, 105)) + 'Z'
}

function island({ rim, ink, blank, line, light, disk, star, paper, solid }) {
  const surround = rim(petals()) + repeat(14, i => rotate(i * 360 / 14, disk(120, 24, 2.1)))
  const sun = disk(121, 95, 28, solid, 1.2) +
    light('M93 104H149M92 111H146M100 118H141', 3) +
    line('M120 44V56M98 51 104 60M134 57 141 46M83 65 92 71', 3) +
    line('M67 57Q73 55 80 61Q83 54 90 54', 2.8) + star(171, 56, 5)
  const beach = ink('M41 149Q69 135 109 142Q145 132 161 140Q188 140 200 153Q156 163 41 156Z') +
    line('M39 147H63M175 141H199M40 164Q60 155 80 164T120 164T160 164T200 164', 3.3) +
    line('M50 174Q66 165 83 174T117 174T151 174T185 174M66 184Q79 177 92 184T118 184T144 184T170 184', 3.2) +
    light('M72 151Q95 146 118 150M143 145H161', 2.6) +
    star(120, 198, 7) + line('M99 196H108M132 196H141', 2.2)
  const leaves = 'M76 93Q57 84 39 108Q44 86 60 85L55 82Q65 81 74 87Q64 70 49 79Q62 61 78 81Q86 67 107 73Q86 76 83 88Q106 82 118 105Q108 97 104 99L103 96Q99 98 87 94Q103 110 99 117Q90 105 81 104L79 96Q64 107 64 122Q53 103 76 93Z'
  const palm = light(leaves, 9) + blank('M88 145Q92 110 73 96L81 92Q105 107 103 145Z', 3.7) +
    line('M88 110 93 107M92 119 98 116M93 128 100 126M93 137 101 135', 2.6) +
    ink(leaves) + disk(76, 98, 4.5, paper, 2.5) + disk(82, 101, 3.6)
  const towerBody = 'M131 145 143 84H163L175 145Z'
  const tower = light(towerBody, 11) + light('M142 83V66H164V83ZM136 83H170V89H136Z', 8) +
    blank(towerBody, 4.1) +
    ink('M141 96H165L167 105H139ZM137 118H169L171 128H135Z', 1.7) +
    ink('M147 144V136Q153 129 159 136V144Z') +
    blank('M142 83V66H164V83Z', 3.4) +
    ink('M136 67L153 54 170 67ZM136 83H170V89H136Z', 1.8) +
    disk(153, 75, 3.6) + line('M153 58V49M137 75V83M169 75V83M176 71l10-4M178 78l8 4', 2.5)
  return surround + sun + beach + palm + tower
}

const designs = {
  arrival: ['#cb5726', arrival],
  post: ['#ba402c', post],
  puzzle: ['#b17118', puzzle],
  sky: ['#384a84', sky],
  chess: ['#225844', chess],
  island: ['#0b807c', island]
}

// A few uneven, short interruptions in the ink simulate a paper impression.
// These all lie within the smallest die. No masks, filters or shared SVG IDs.
const grain = repeat(114, i => {
  const angle = i * 2.39996
  const r = Math.sqrt(i / 114) * 88
  return 'M' + Math.round(120 + r * Math.cos(angle)) + ' ' + Math.round(120 + r * Math.sin(angle)) +
    (i % 5 ? 'h1' : 'l2-1')
})

export function stampSvg(id, earned = true) {
  if (!Object.hasOwn(designs, id)) throw new RangeError('Unknown stamp')
  const [color, draw] = designs[id]
  const colored = earned || id === 'arrival'
  const plate = die(color, colored)
  return '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 240 240" stroke-linecap="round" stroke-linejoin="round">' +
    draw(plate) + (colored ? '<g opacity=".66">' + plate.light(grain, 1.2) + '</g>' : '') + '</svg>'
}
