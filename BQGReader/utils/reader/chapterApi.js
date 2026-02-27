/**
 * @file chapterApi.js
 * @description 章节 API：获取章节列表、章节正文。对接 apibi.cc 接口。
 */

const BASE_URL = 'https://apibi.cc/api'

/**
 * 获取书籍章节列表
 * @param {string} bookId
 * @returns {Promise<{ list: string[] }>}
 */
export function fetchChapterList(bookId) {
  return new Promise((resolve, reject) => {
    uni.request({
      url: `${BASE_URL}/booklist`,
      method: 'GET',
      data: { id: bookId },
      success: (res) => {
        const list = res.data?.list ?? []
        resolve({ list })
      },
      fail: reject
    })
  })
}

/**
 * 获取章节正文
 * @param {string} bookId
 * @param {number} chapterNum
 * @returns {Promise<string>}
 */
export function fetchChapterContent(bookId, chapterNum) {
  return new Promise((resolve, reject) => {
    uni.request({
      url: `${BASE_URL}/chapter`,
      method: 'GET',
      data: { id: bookId, chapterid: chapterNum },
      success: (res) => {
        const txt = res.data?.txt ?? ''
        resolve(txt)
      },
      fail: reject
    })
  })
}
