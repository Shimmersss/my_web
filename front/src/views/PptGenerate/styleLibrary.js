export const specimenLabels = ['封面', '目录', '章节', '正文', '结尾']

export function filterTemplates(templates, query, family) {
  const terms = query.normalize('NFKC').toLowerCase().trim().split(/\s+/)
  return templates.filter(item => {
    if (family && item.family !== family) return false
    const text = [item.name, item.design, item.displayName, item.family, item.description]
      .join(' ').normalize('NFKC').toLowerCase().replaceAll('-', ' ')
    return terms.every(term => text.includes(term.replaceAll('-', ' ')))
  })
}

function luminance(color) {
  const [r, g, b] = color.slice(1).match(/../g).map(hex => {
    const c = parseInt(hex, 16) / 255
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4
  })
  return r * .2126 + g * .7152 + b * .0722
}

export function contrastRatio(a, b) {
  const first = luminance(a)
  const second = luminance(b)
  return (Math.max(first, second) + .05) / (Math.min(first, second) + .05)
}

// The API supplies colors, not a promise that a given cover is dark.
export function specimenInk(template, index) {
  const [accent, cover, highlight, paper, text] = ['14627E', '072B49', '71D7CA', 'FFFFFF', '142636']
    .map((fallback, i) => {
      const color = template.palette?.[i]?.replace?.(/^#/, '')
      return '#' + (/^[a-f0-9]{6}$/i.test(color) ? color : fallback)
    })
  const background = index % 2 ? paper : cover
  const ink = [text, '#ffffff', '#12171c', '#000000'].find(c => contrastRatio(c, background) >= 4.5)
  return { accent, highlight, background, ink, secondary: contrastRatio(accent, background) >= 4.5 ? accent : ink }
}
