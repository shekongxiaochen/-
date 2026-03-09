/**
 * @file pagination.js
 * @description 分页工具：根据屏幕尺寸和字号将正文拆成多页。用于阅读页翻页展示。
 */
/**
 * 将内容按“行数 + 每行字符数”分页
 * @param {string} text - 章节正文
 * @param {object} opts - { systemInfo, pageHeight, fontSize }
 * @returns {string[]} 分页后的每页内容
 */
export function paginateContent(text, opts = {}) {
  if (!text) return []

  const { systemInfo, pageHeight, fontSize = 17 } = opts
  if (!systemInfo || !pageHeight) {
    return [text]
  }

  const lineHeight = 1.8
  const lineHeightPx = fontSize * lineHeight

  const titleHeight = 28
  const paddingTop = 8
  // 底部需要给时间 + 页码留出更多空间，避免文字顶到叠加区域
  const paddingBottom = 40
  const maxHeight = pageHeight - titleHeight - paddingTop - paddingBottom

  const paddingHorizontal = 36
  const availableWidth = systemInfo.windowWidth - paddingHorizontal

  const CHAR_WIDTH_FACTOR = 1.02
  const charsPerLine = Math.max(
    5,
    Math.floor(availableWidth / (fontSize * CHAR_WIDTH_FACTOR))
  )

  let linesPerPage = Math.floor(maxHeight / lineHeightPx)
  if (linesPerPage < 1) linesPerPage = 1

  const lineEndIndices = []
  let col = 0
  let lastBreakIndex = 0

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '\n') {
      lineEndIndices.push(i + 1)
      col = 0
      lastBreakIndex = i + 1
    } else {
      col += 1
      if (col >= charsPerLine) {
        lineEndIndices.push(i + 1)
        col = 0
        lastBreakIndex = i + 1
      }
    }
  }

  if (lastBreakIndex < text.length) {
    lineEndIndices.push(text.length)
  }

  if (lineEndIndices.length === 0) {
    return [text]
  }

  const pages = []
  const totalLines = lineEndIndices.length
  let currentLineIndex = 0

  while (currentLineIndex < totalLines) {
    const startLineIndex = currentLineIndex
    const endLineIndex = Math.min(
      startLineIndex + linesPerPage - 1,
      totalLines - 1
    )

    const startCharIndex =
      startLineIndex === 0 ? 0 : lineEndIndices[startLineIndex - 1]
    const endCharIndex = lineEndIndices[endLineIndex]

    pages.push(text.slice(startCharIndex, endCharIndex))
    currentLineIndex = endLineIndex + 1
  }

  return pages
}
