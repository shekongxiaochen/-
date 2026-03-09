<!--
  章节目录页 chapters.vue
  - 显示书籍章节列表，支持跳转到指定章节阅读
  - 加入书架、已读/未读标记
-->
<template>
    <view :class="['page', { 'night-mode': isNightMode }]">
      <view class="book-info">
        <text class="book-title">{{ title }}</text>
        <text class="book-author">{{ author }}</text>
        <view class="book-action-bar">
          <view v-if="!isInBookshelf()" class="action-btn" @click="addToBookshelf">
            <text>加入书架</text>
          </view>
          <view v-else class="action-btn added">
            <text>已在书架</text>
          </view>
        </view>
      </view>
  
      <view v-if="loading" class="loading">加载中...</view>
  
      <scroll-view
        v-else
        scroll-y
        class="list"
        :scroll-into-view="scrollIntoViewId"
        scroll-with-animation
      >
        <view
          v-for="chapter in chapters"
          :key="chapter.index"
          :id="`chapter-${chapter.index}`"
          class="chapter-item"
          :class="{
            read: isChapterRead(chapter.index),
            current: chapter.index === lastChapterNum,
            unread: !isChapterRead(chapter.index)
          }"
          @click="goRead(chapter)"
        >
          <text class="chapter-text">{{ chapter.index }}. {{ chapter.title }}</text>
          <text v-if="chapter.index === lastChapterNum" class="chapter-badge">读到</text>
        </view>
      </scroll-view>
      <global-tts-bar />
    </view>
  </template>
  
<script setup>
import { ref, nextTick } from 'vue'
import GlobalTtsBar from '@/components/global-tts-bar/global-tts-bar.vue'
  import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
  import { useStore } from 'vuex'
  
  const bookId = ref('')
  const title = ref('')
  const author = ref('')
  const chapters = ref([])
  const loading = ref(false)
  const lastChapterNum = ref(0) // 最后阅读的章节号
  const scrollIntoViewId = ref('') // 精确滚动到的章节 id
  const readChapterMap = ref({}) // 已阅读章节的映射：{ index: true }
  const isNightMode = ref(false)
  const store = useStore()

  const isChapterRead = (index) => {
    return !!readChapterMap.value[index]
  }
  let navigateTimer = null // 导航定时器
  
  onLoad((options) => {
    bookId.value = options.bookId || ''
    title.value = decodeURIComponent(options.title || '')
    author.value = decodeURIComponent(options.author || '')
    if (bookId.value) {
      loadLastReadChapter()
      fetchChapters()
    }
  })

  // 页面显示时，同步全局主题并刷新阅读进度（从阅读页返回时更新）
  onShow(() => {
    try {
      const night = uni.getStorageSync('reader_nightMode')
      if (night === '1') {
        isNightMode.value = true
        store.commit('setTheme', 'dark')
      } else if (night === '0') {
        isNightMode.value = false
        store.commit('setTheme', 'light')
      }
    } catch (e) {
      console.error('加载夜间模式失败', e)
    }
    if (bookId.value) loadLastReadChapter()
  })
  
  // 加载最后阅读的章节
  const loadLastReadChapter = () => {
    try {
      const data = uni.getStorageSync('bookshelf') || '[]'
      const books = JSON.parse(data)
      const book = books.find(b => b.id === bookId.value)
      if (book) {
        if (book.lastChapterNum) {
          lastChapterNum.value = parseInt(book.lastChapterNum)
        }
        // 读取已读章节列表（仅标记真实读过的章节）
        if (Array.isArray(book.readChapters)) {
          const map = {}
          book.readChapters.forEach(num => {
            const idx = parseInt(num)
            if (!isNaN(idx)) {
              map[idx] = true
            }
          })
          readChapterMap.value = map
        } else {
          readChapterMap.value = {}
        }
      }
    } catch (e) {
      console.error('加载阅读进度失败', e)
    }
  }
  
  const fetchChapters = () => {
    loading.value = true
    uni.request({
      url: 'https://apibi.cc/api/booklist',
      method: 'GET',
      data: { id: bookId.value },
      success: (res) => {
        const list = res.data && res.data.list ? res.data.list : []
        chapters.value = list.map((t, i) => ({
          title: t,
          index: i + 1
        }))

        // 目录打开时，精确将当前阅读章节滚动到视野内
        nextTick(() => {
          if (lastChapterNum.value > 0) {
            // 为确保触发滚动，先清空再设置
            scrollIntoViewId.value = ''
            nextTick(() => {
              scrollIntoViewId.value = `chapter-${lastChapterNum.value}`
            })
          } else {
            scrollIntoViewId.value = ''
          }
        })
      },
      fail: (err) => {
        console.error('获取章节失败', err)
        uni.showToast({ title: '获取章节失败', icon: 'none' })
      },
      complete: () => {
        loading.value = false
      }
    })
  }
  
  // 检查是否已在书架
  const isInBookshelf = () => {
    try {
      const data = uni.getStorageSync('bookshelf') || '[]'
      const books = JSON.parse(data)
      return books.some(b => b.id === bookId.value)
    } catch (e) {
      return false
    }
  }

  // 加入书架
  const addToBookshelf = () => {
    try {
      const data = uni.getStorageSync('bookshelf') || '[]'
      const books = JSON.parse(data)
      
      if (books.some(b => b.id === bookId.value)) {
        uni.showToast({ title: '已在书架中', icon: 'none' })
        return
      }
      
      books.push({
        id: bookId.value,
        title: title.value,
        author: author.value,
        lastChapter: null,
        lastChapterNum: null,
        addTime: Date.now()
      })
      
      uni.setStorageSync('bookshelf', JSON.stringify(books))
      uni.showToast({ title: '已加入书架', icon: 'success' })
    } catch (e) {
      console.error('加入书架失败', e)
      uni.showToast({ title: '操作失败', icon: 'none' })
    }
  }

  // 更新阅读进度
  const updateReadingProgress = (chapter) => {
    try {
      const data = uni.getStorageSync('bookshelf') || '[]'
      const books = JSON.parse(data)
      const index = books.findIndex(b => b.id === bookId.value)
      
      if (index !== -1) {
        books[index].lastChapter = chapter.title
        books[index].lastChapterNum = chapter.index
        books[index].lastReadTime = Date.now()
        // 维护已读章节列表（只把真正点进去阅读的章节记为已读）
        const existing = Array.isArray(books[index].readChapters)
          ? books[index].readChapters
          : []
        if (!existing.includes(chapter.index)) {
          existing.push(chapter.index)
        }
        books[index].readChapters = existing
        // 同步更新内存中的已读映射
        readChapterMap.value = {
          ...readChapterMap.value,
          [chapter.index]: true
        }
        // 同步更新内存中的已读映射
        readChapterMap.value = {
          ...readChapterMap.value,
          [chapter.index]: true
        }
        // 计算阅读进度百分比
        if (chapters.value.length > 0) {
          const progress = Math.round((chapter.index / chapters.value.length) * 100)
          books[index].readProgress = progress
        }
        uni.setStorageSync('bookshelf', JSON.stringify(books))
        lastChapterNum.value = chapter.index
      }
    } catch (e) {
      console.error('更新阅读进度失败', e)
    }
  }

  const goRead = (chapter) => {
    updateReadingProgress(chapter) // 更新进度
    const ctitle = encodeURIComponent(chapter.title || '')
    const btitle = encodeURIComponent(title.value || '')
    const bauthor = encodeURIComponent(author.value || '')
    // 获取当前页面栈
    const pages = getCurrentPages()
    // 如果页面栈中有阅读页（说明是从阅读页跳转到目录页的），则关闭目录页并替换阅读页
    // 这样返回时会直接回到书架
    const hasReadPage = pages.some(page => page.route === 'pages/read/read')
    if (hasReadPage && pages.length > 1) {
      // 先关闭当前目录页
      uni.navigateBack({
        delta: 1,
        success: () => {
          // 延迟一下确保页面关闭完成，然后替换之前的阅读页
          if (navigateTimer) {
            clearTimeout(navigateTimer)
          }
          navigateTimer = setTimeout(() => {
            uni.redirectTo({
              url: `/pages/read/read?bookId=${bookId.value}&chapterNum=${chapter.index}&title=${ctitle}&bookTitle=${btitle}&bookAuthor=${bauthor}`
            })
            navigateTimer = null
          }, 100)
        }
      })
    } else {
      // 如果没有阅读页（直接从搜索页跳转过来的），正常跳转
      uni.navigateTo({
        url: `/pages/read/read?bookId=${bookId.value}&chapterNum=${chapter.index}&title=${ctitle}&bookTitle=${btitle}&bookAuthor=${bauthor}`
      })
    }
  }
  
  // 页面卸载时清理资源
  onUnload(() => {
    // 清理定时器
    if (navigateTimer) {
      clearTimeout(navigateTimer)
      navigateTimer = null
    }
    // 清理响应式数据引用
    chapters.value = []
  })
  </script>
  
  <style scoped>
  .page {
    flex: 1;
    background: #f3f4f6;
    padding: 12px 14px 0;
    box-sizing: border-box;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "PingFang SC",
      "Helvetica Neue", Arial, sans-serif;
  }
  
  /* 顶部书籍信息卡片 */
  .book-info {
    padding: 12px 14px;
    margin-bottom: 10px;
    background-color: #ffffff;
    border-radius: 16px;
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
    border: 1px solid rgba(15, 23, 42, 0.02);
  }
  
  .book-title {
    font-size: 18px;
    font-weight: 600;
    color: #111827;
    margin-bottom: 4px;
  }
  
  .book-author {
    font-size: 13px;
    color: #6b7280;
    margin-bottom: 8px;
  }

  .book-action-bar {
    margin-top: 8px;
  }

  .action-btn {
    display: inline-block;
    padding: 6px 14px;
    background-color: #6b7280;
    border-radius: 8px;
  }

  .action-btn text {
    font-size: 12px;
    color: #ffffff;
  }

  .action-btn.added {
    background-color: #d1d5db;
  }

  .action-btn.added text {
    color: #6b7280;
  }
  
  /* 加载态 */
  .loading {
    padding: 24px 0;
    text-align: center;
    color: #6b7280;
    font-size: 13px;
  }
  
  /* 章节列表容器 */
  .list {
    height: calc(100vh - 110px);
    padding-bottom: 16px;
  }
  
  /* 单条章节行：类似 iOS 设置列表风格 */
  .chapter-item {
    padding: 10px 14px;
    background-color: #ffffff;
    border-bottom-width: 1px;
    border-bottom-color: #e5e7eb;
    border-bottom-style: solid;
    display: flex;
    align-items: center;
    justify-content: space-between;
  transition: background-color 0.15s ease, transform 0.1s ease;
  }
  
  .chapter-item:last-child {
    border-bottom-width: 0;
  }
  
  .chapter-text {
    flex: 1;
    font-size: 14px;
  color: #6b7280; /* 默认作为未读颜色：偏灰 */
  }
  
.chapter-item.read .chapter-text {
  /* 已读：颜色更深一些，看起来更“点亮”过 */
  color: #111827;
  }
  
  .chapter-item.current .chapter-text {
  color: #111827;
    font-weight: 600;
  }

.chapter-item.current {
  background-color: #f3f4ff;
}

.chapter-item.unread .chapter-text {
  /* 未读：保持偏灰，和已读区分开 */
  color: #9ca3af;
}

  .chapter-badge {
    font-size: 12px;
    color: #6b7280;
    background-color: #e5e7eb;
    padding: 2px 8px;
    border-radius: 10px;
    margin-left: 8px;
  }

  /* 夜间模式整体配色 */
  .page.night-mode {
    background: #111827;
  }

  .page.night-mode .book-info {
    background-color: #1f2933;
    border-color: rgba(15, 23, 42, 0.4);
  }

  .page.night-mode .book-title {
    color: #e5e7eb;
  }

  .page.night-mode .book-author {
    color: #9ca3af;
  }

  .page.night-mode .action-btn {
    background-color: #4b5563;
  }

  .page.night-mode .action-btn.added {
    background-color: #374151;
  }

  .page.night-mode .action-btn text {
    color: #e5e7eb;
  }

  .page.night-mode .loading {
    color: #9ca3af;
  }

  .page.night-mode .chapter-item {
    background-color: #1f2933;
    border-bottom-color: #374151;
  }

  .page.night-mode .chapter-item.read .chapter-text,
  .page.night-mode .chapter-item.current .chapter-text {
    color: #e5e7eb;
  }

  .page.night-mode .chapter-item.unread .chapter-text {
    color: #6b7280;
  }

  .page.night-mode .chapter-item.current {
    background-color: #111827;
  }

  .page.night-mode .chapter-badge {
    background-color: #374151;
    color: #e5e7eb;
  }
  </style>
