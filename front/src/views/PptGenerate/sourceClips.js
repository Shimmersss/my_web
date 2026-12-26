// Build a new text attachment only from confirmed segments. The PDF, its name,
// and the rest of its text have no place in a presentation request.
export function makeClips(original, pieces, previous) {
  if (!pieces?.length || pieces.some(piece => !Number.isSafeInteger(piece.page) || piece.page < 1 || !piece.text?.trim())) {
    throw new Error('请先摘取有效文字')
  }
  const chosen = pieces.map(({ page, text }) => ({ page, text }))
  if (previous?.original === original && previous.pieces.length === chosen.length &&
    chosen.every(({ page, text }, i) => page === previous.pieces[i].page && text === previous.pieces[i].text)) {
    // Keep File identity and the submission key when review made no changes.
    return previous
  }
  const content = chosen.map(({ page, text }) => '【原文第 ' + page + ' 页】\n' + text).join('\n\n')
  return {
    original,
    pieces: chosen,
    file: new File([content], 'PDF 摘录.txt', { type: 'text/plain;charset=utf-8' }),
  }
}
