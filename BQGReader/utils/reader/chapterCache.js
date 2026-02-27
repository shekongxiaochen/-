/**
 * @file chapterCache.js
 * @description 本地章节缓存：将章节正文写入 uni.storage，用于秒开上次阅读、跨章秒开。限制最多缓存 3 章。
 */

export const LOCAL_CHAPTER_CACHE_LIMIT = 3

export function getLocalChapterCacheKey(bookId, chapterNum) {
  return `chapterContent_${bookId}_${chapterNum}`
}

export function getLocalChapterCacheIndexKey(bookId) {
  return `chapterContentIndex_${bookId}`
}

export function loadLocalChapterCache(bookId, chapterNum) {
  try {
    const key = getLocalChapterCacheKey(bookId, chapterNum)
    const raw = uni.getStorageSync(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.content !== 'string') return null
    return parsed
  } catch (e) {
    console.error('读取本地章节缓存失败', e)
    return null
  }
}

export function saveLocalChapterCache(bookId, chapterNum, content, title) {
  try {
    const key = getLocalChapterCacheKey(bookId, chapterNum)
    const now = Date.now()
    const payload = {
      content,
      title: title || '',
      updatedAt: now
    }
    uni.setStorageSync(key, JSON.stringify(payload))

    const idxKey = getLocalChapterCacheIndexKey(bookId)
    let indexList = []
    const idxRaw = uni.getStorageSync(idxKey)
    if (idxRaw) {
      try {
        indexList = JSON.parse(idxRaw) || []
      } catch (_) {
        indexList = []
      }
    }

    const existing = indexList.find((x) => x && x.chapterNum === chapterNum)
    if (existing) {
      existing.updatedAt = now
    } else {
      indexList.push({ chapterNum, updatedAt: now })
    }

    indexList = indexList
      .filter((x) => x && Number.isFinite(x.chapterNum))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))

    const toRemove = indexList.slice(LOCAL_CHAPTER_CACHE_LIMIT)
    const kept = indexList.slice(0, LOCAL_CHAPTER_CACHE_LIMIT)

    toRemove.forEach((item) => {
      try {
        const removeKey = getLocalChapterCacheKey(bookId, item.chapterNum)
        uni.removeStorageSync(removeKey)
      } catch (e) {}
    })

    uni.setStorageSync(idxKey, JSON.stringify(kept))
  } catch (e) {
    console.error('保存本地章节缓存失败', e)
  }
}
