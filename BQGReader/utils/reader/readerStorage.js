/**
 * @file readerStorage.js
 * @description 阅读进度持久化：页索引、阅读进度。用于保存/恢复当前页、同步书架阅读进度。
 */

/**
 * 加载保存的页索引
 * @param {string} bookId
 * @param {number} chapterNum
 * @returns {number}
 */
export function loadPageIndex(bookId, chapterNum) {
  try {
    const key = `pageIndex_${bookId}_${chapterNum}`
    const saved = uni.getStorageSync(key)
    if (saved !== null && saved !== undefined && saved !== '') {
      return parseInt(saved) || 0
    }
    return 0
  } catch (e) {
    console.error('加载页索引失败', e)
    return 0
  }
}

/**
 * 保存页索引
 * @param {string} bookId
 * @param {number} chapterNum
 * @param {number} pageIndex
 */
export function savePageIndex(bookId, chapterNum, pageIndex) {
  try {
    const key = `pageIndex_${bookId}_${chapterNum}`
    uni.setStorageSync(key, String(pageIndex))
  } catch (e) {
    console.error('保存页索引失败', e)
  }
}

/**
 * 保存阅读进度到书架
 * @param {string} bookId
 * @param {{ chapterNum: number, chapterTitle: string, totalChapters: number }} data
 */
export function saveReadingProgress(bookId, data) {
  try {
    const { chapterNum, chapterTitle, totalChapters } = data
    const raw = uni.getStorageSync('bookshelf') || '[]'
    const books = JSON.parse(raw)
    const index = books.findIndex((b) => b.id === bookId)
    if (index === -1) return

    books[index].lastChapter = chapterTitle
    books[index].lastChapterNum = String(chapterNum)
    books[index].lastReadTime = Date.now()

    const existing = Array.isArray(books[index].readChapters) ? books[index].readChapters : []
    if (!existing.includes(chapterNum)) existing.push(chapterNum)
    books[index].readChapters = existing

    if (totalChapters > 0) {
      books[index].readProgress = Math.round((chapterNum / totalChapters) * 100)
    }
    uni.setStorageSync('bookshelf', JSON.stringify(books))
  } catch (e) {
    console.error('保存阅读进度失败', e)
  }
}
