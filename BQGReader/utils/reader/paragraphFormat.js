/**
 * @file paragraphFormat.js
 * @description 段落格式化工具：每段开头空两格，段与段之间空一行。用于阅读页正文排版。
 */
export function formatParagraphs(text) {
  if (!text) return ''

  let processedText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  processedText = processedText.replace(/\n{3,}/g, '\n\n')

  const paragraphs = processedText.split(/\n+/)
  const formattedParagraphs = []

  for (let i = 0; i < paragraphs.length; i++) {
    const paragraph = paragraphs[i].trim()
    if (paragraph === '') continue

    const lines = paragraph.split('\n')
    const formattedLines = []

    for (let j = 0; j < lines.length; j++) {
      const line = lines[j].trim()
      if (line === '') continue
      if (j === 0) {
        formattedLines.push('　　' + line)
      } else {
        formattedLines.push(line)
      }
    }

    if (formattedLines.length > 0) {
      formattedParagraphs.push(formattedLines.join('\n'))
    }
  }

  let result = formattedParagraphs.join('\n\n')
  result = result.replace(/^\n+|\n+$/g, '')
  return result
}
