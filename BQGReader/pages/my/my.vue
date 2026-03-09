<template>
  <view class="page">
    <scroll-view scroll-y class="list">
      <view class="menu-item" @click="goToBookshelf">
        <view class="menu-content">
          <text class="menu-title">我的书架</text>
          <text class="menu-desc">查看收藏的小说</text>
        </view>
        <text class="menu-arrow">›</text>
      </view>
      
      <!-- 最近阅读 -->
      <view v-if="lastReadBook" class="last-read-card" @click="continueRead(lastReadBook)">
        <view class="last-read-content">
          <view class="last-read-header">
            <text class="last-read-label">最近阅读</text>
          </view>
          <text class="last-read-title">{{ lastReadBook.title }}</text>
          <text class="last-read-author">{{ lastReadBook.author }}</text>
          <text v-if="lastReadBook.lastChapter" class="last-read-chapter">
            读到：{{ lastReadBook.lastChapter }}
          </text>
        </view>
        <text class="last-read-arrow">›</text>
      </view>
    </scroll-view>
    <global-tts-bar />
  </view>
</template>

<script setup>
import { ref } from 'vue'
import GlobalTtsBar from '@/components/global-tts-bar/global-tts-bar.vue'
import { onLoad, onShow } from '@dcloudio/uni-app'

const lastReadBook = ref(null)

// 加载最近阅读的书籍
const loadLastReadBook = () => {
  try {
    const data = uni.getStorageSync('bookshelf') || '[]'
    const books = JSON.parse(data)
    
    // 找出有阅读记录且最后阅读时间最新的书
    const readBooks = books.filter(b => b.lastReadTime)
    if (readBooks.length > 0) {
      // 按最后阅读时间排序，取最新的
      readBooks.sort((a, b) => (b.lastReadTime || 0) - (a.lastReadTime || 0))
      lastReadBook.value = readBooks[0]
    } else {
      lastReadBook.value = null
    }
  } catch (e) {
    console.error('加载最近阅读失败', e)
    lastReadBook.value = null
  }
}

// 继续阅读
const continueRead = (book) => {
  const title = encodeURIComponent(book.title || '')
  const author = encodeURIComponent(book.author || '')
  
  // 如果有阅读进度，直接跳转到阅读页
  if (book.lastChapterNum) {
    const chapterTitle = encodeURIComponent(book.lastChapter || '')
    uni.navigateTo({
      url: `/pages/read/read?bookId=${book.id}&chapterNum=${book.lastChapterNum}&title=${chapterTitle}&bookTitle=${title}&bookAuthor=${author}`
    })
  } else {
    // 否则跳转到章节列表页
    uni.navigateTo({
      url: `/pages/chapters/chapters?bookId=${book.id}&title=${title}&author=${author}`
    })
  }
}

const goToBookshelf = () => {
  uni.navigateTo({
    url: '/pages/bookshelf/bookshelf'
  })
}

// 页面加载时初始化
onLoad(() => {
  loadLastReadBook()
})

// 页面显示时刷新（从其他页面返回时）
onShow(() => {
  loadLastReadBook()
})
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: linear-gradient(180deg, #f5f7fb 0%, #f2f4f7 40%, #eef0f4 100%);
  padding: 12px 14px 0;
  box-sizing: border-box;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "PingFang SC",
    "Helvetica Neue", Arial, sans-serif;
}

.list {
  height: calc(100vh - 60px);
  padding-bottom: 16px;
}

.menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 14px;
  margin-bottom: 10px;
  background-color: #ffffff;
  border-radius: 16px;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.02);
}

.menu-content {
  flex: 1;
}

.menu-title {
  font-size: 17px;
  font-weight: 600;
  color: #111827;
  margin-bottom: 4px;
  display: block;
}

.menu-desc {
  font-size: 13px;
  color: #6b7280;
  display: block;
}

.menu-arrow {
  font-size: 24px;
  color: #9ca3af;
  margin-left: 12px;
}

/* 最近阅读卡片 */
.last-read-card {
  display: flex;
  align-items: center;
  padding: 16px 14px;
  margin-bottom: 10px;
  background-color: #ffffff;
  border-radius: 16px;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.02);
}

.last-read-content {
  flex: 1;
}

.last-read-header {
  margin-bottom: 8px;
}

.last-read-label {
  font-size: 12px;
  color: #9ca3af;
  font-weight: 500;
}

.last-read-title {
  font-size: 17px;
  font-weight: 600;
  color: #111827;
  margin-bottom: 6px;
  display: block;
}

.last-read-author {
  font-size: 13px;
  color: #6b7280;
  margin-bottom: 4px;
  display: block;
}

.last-read-chapter {
  font-size: 12px;
  color: #9ca3af;
  display: block;
}

.last-read-arrow {
  font-size: 24px;
  color: #9ca3af;
  margin-left: 12px;
}
</style>
