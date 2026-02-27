/**
 * @file contentClean.js
 * @description 正文清洗工具：移除广告/水印正则、归一化空白。用于章节内容加载后清洗。
 */

/** 广告/水印正则 */
const CLEAN_PATTERNS = [
  /mdxs8[◆◇＊\*]?cc/gi,
  /xiaojinyu8[☆★＊\*]?cc/gi,
  /mdxs8/gi,
  /xiaojinyu8/gi,
  /xiao\s*jinyu8/gi,
  /([a-z0-9]+\s*[◆◇☆★\*]+\s*[a-z0-9]+)/gi
]

/**
 * 清洗章节正文
 * @param {string} text
 * @returns {string}
 */
export function cleanChapterContent(text) {
  if (!text || typeof text !== 'string') return ''
  let txt = text
  CLEAN_PATTERNS.forEach((reg) => {
    txt = txt.replace(reg, '')
  })
  txt = txt.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n')
  return txt
}
