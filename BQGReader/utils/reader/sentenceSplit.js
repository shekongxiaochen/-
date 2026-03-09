/**
 * @file sentenceSplit.js
 * @description 将文本按句分割，用于听书时展示已读/未读
 * 按 。！？；\n 分割，保留标点
 */
export function splitIntoSentences(text) {
  if (!text || typeof text !== 'string') return []
  const trimmed = text.trim()
  if (!trimmed) return []
  const parts = trimmed.split(/(?<=[。！？；\n])/g)
  return parts.map(p => p.trim()).filter(p => p.length > 0)
}

/**
 * 将页面数组转为带 pageIndex 的句子段（按句分割，段多停顿多）
 * @param {string[]} pages - 每页全文
 * @param {number} startPageIndex - 起始页索引
 * @returns {{text: string, pageIndex: number}[]}
 */
export function pagesToSegments(pages, startPageIndex = 0) {
  const segments = []
  for (let i = 0; i < pages.length; i++) {
    const sents = splitIntoSentences(pages[i] || '')
    for (const t of sents) {
      if (t) segments.push({ text: t, pageIndex: startPageIndex + i })
    }
  }
  return segments
}

/**
 * 将页面数组转为按页合并的段（一页一段，段内逗号等自然停顿，段间无额外停顿）
 * 用于听书时减少 speak 调用次数，使停顿接近逗号
 * @param {string[]} pages - 每页全文
 * @param {number} startPageIndex - 起始页索引
 * @returns {{text: string, pageIndex: number}[]}
 */
export function pagesToPageSegments(pages, startPageIndex = 0) {
  const segments = []
  for (let i = 0; i < pages.length; i++) {
    const text = (pages[i] || '').trim()
    if (text) segments.push({ text, pageIndex: startPageIndex + i })
  }
  return segments
}

/**
 * 将页面数组合并为较大的段，减少停顿（每段包含多页，用字符数估算翻页时机）
 * @param {string[]} pages - 每页全文
 * @param {number} startPageIndex - 起始页索引
 * @param {number} charsPerSegment - 每段目标字符数（默认 1200）
 * @returns {{text: string, pageIndex: number, pageOffsets: {pageIndex: number, charOffset: number}[]}[]}
 */
export function pagesToMergedSegments(pages, startPageIndex = 0, charsPerSegment = 1200) {
  // 当前已不再使用；保留占位，避免潜在引用报错
  return pagesToPageSegments(pages, startPageIndex)
}

/**
 * 将页面数组合并为“按大块”的段，减少 speak() 次数，保证翻页时不断音
 * - 每个 segment 由多页拼接而成（尽量接近 maxChars）
 * - pageOffsets 记录每页在本 segment 内的起始字符索引，用于 onRange 同步翻页
 *
 * @param {string[]} pages
 * @param {number} startPageIndex
 * @param {number} maxChars - 单段最大字符数（不同引擎有上限，保守取 3500 左右）
 * @returns {{text: string, pageIndex: number, pageOffsets: {offset:number,pageIndex:number}[]}[]}
 */
export function pagesToChunkSegments(pages, startPageIndex = 0, maxChars = 3500) {
  const segments = []
  const SEP = '\n\n'

  let buf = ''
  let bufOffsets = []
  let bufFirstPageIndex = null

  const flush = () => {
    const t = buf.trim()
    if (t) {
      segments.push({
        text: buf,
        pageIndex: bufFirstPageIndex ?? startPageIndex,
        pageOffsets: bufOffsets
      })
    }
    buf = ''
    bufOffsets = []
    bufFirstPageIndex = null
  }

  for (let i = 0; i < pages.length; i++) {
    const pageIdx = startPageIndex + i
    const pageText = (pages[i] || '').trim()
    if (!pageText) continue

    const nextLen = (buf ? (buf.length + SEP.length) : buf.length) + pageText.length
    if (buf && nextLen > maxChars) {
      flush()
    }
    if (!buf) {
      bufFirstPageIndex = pageIdx
      bufOffsets.push({ offset: 0, pageIndex: pageIdx })
      buf = pageText
    } else {
      const off = buf.length + SEP.length
      bufOffsets.push({ offset: off, pageIndex: pageIdx })
      buf = buf + SEP + pageText
    }
  }

  flush()
  return segments
}
