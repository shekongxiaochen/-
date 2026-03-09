<template>
    <view class="page">
      <view class="search-bar">
        <input
          class="search-input"
          v-model="keyword"
          placeholder="请输入小说名或作者"
          confirm-type="search"
          @confirm="doSearch"
        />
        <button class="search-btn" type="primary" @click="doSearch">搜索</button>
      </view>
  
      <view v-if="loading" class="loading">加载中...</view>
  
      <scroll-view v-else scroll-y class="list">
        <view
          v-for="book in books"
          :key="book.id"
          class="book-item"
          @click="goChapters(book)"
        >
          <view class="book-content">
            <view class="book-header">
              <text class="book-title">{{ book.title }}</text>
              <view class="book-action" @click.stop="addToBookshelf(book, $event)">
                <text class="add-btn-text">
                  {{ isInBookshelf(book.id) ? '已在书架' : '加入书架' }}
                </text>
              </view>
            </view>
            <text class="book-author">{{ book.author }}</text>
            <text class="book-intro">{{ book.intro }}</text>
          </view>
        </view>
      </scroll-view>
      <global-tts-bar />
    </view>
  </template>
  
  <script setup>
  import { ref } from 'vue'
  import GlobalTtsBar from '@/components/global-tts-bar/global-tts-bar.vue'
  
  const keyword = ref('')
  const books = ref([])
  const loading = ref(false)
  
  const doSearch = () => {
    if (!keyword.value.trim()) return
  
    loading.value = true
    uni.request({
      url: 'https://apibi.cc/api/search',
      method: 'GET',
      data: { q: keyword.value },
      success: (res) => {
        const data = res.data && res.data.data ? res.data.data : []
        books.value = data
      },
      fail: (err) => {
        console.error('搜索失败', err)
        uni.showToast({ title: '搜索失败', icon: 'none' })
      },
      complete: () => {
        loading.value = false
      }
    })
  }
  
  const goChapters = (book) => {
    // 传递 bookId、标题、作者到章节列表页
    const title = encodeURIComponent(book.title || '')
    const author = encodeURIComponent(book.author || '')
    uni.navigateTo({
      url: `/pages/chapters/chapters?bookId=${book.id}&title=${title}&author=${author}`
    })
  }

  // 检查是否已在书架
  const isInBookshelf = (bookId) => {
  try {
    const data = uni.getStorageSync('bookshelf') || '[]'
    const books = JSON.parse(data)
    return books.some(b => b.id === bookId)
  } catch (e) {
    return false
  }
}

// 加入书架
const addToBookshelf = (book, e) => {
  e.stopPropagation() // 阻止冒泡，避免触发点击书籍事件
  try {
    const data = uni.getStorageSync('bookshelf') || '[]'
    const books = JSON.parse(data)
    
    // 检查是否已存在
    if (books.some(b => b.id === book.id)) {
      uni.showToast({ title: '已在书架中', icon: 'none' })
      return
    }
    
    // 添加新书
    books.push({
      id: book.id,
      title: book.title,
      author: book.author,
      intro: book.intro,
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
  </script>
  
  <style scoped>
.page {
  flex: 1;
  background: linear-gradient(180deg, #f5f7fb 0%, #f2f4f7 40%, #eef0f4 100%);
  padding: 12px 14px 0;
  box-sizing: border-box;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "PingFang SC",
    "Helvetica Neue", Arial, sans-serif;
}

/* 顶部搜索栏：类似 iOS 搜索框 */
.search-bar {
  display: flex;
  align-items: center;
  padding: 8px 10px;
  margin-bottom: 10px;
  background-color: rgba(255, 255, 255, 0.9);
  border-radius: 16px;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.08);
  backdrop-filter: blur(10px);
}

.search-input {
  flex: 1;
  padding: 8px 10px;
  border: none;
  border-radius: 12px;
  background-color: #f2f3f7;
  font-size: 14px;
  color: #111827;
}

/* 去掉 H5 下 input 默认边框 */
.search-input:focus {
  outline: none;
}

.search-btn {
  margin-left: 10px;
  padding: 0 14px;
  height: 30px;
  line-height: 30px;
  border-radius: 14px;
  background: #6b7280;
  font-size: 14px;
  font-weight: 500;
  color: #ffffff;
  box-shadow: 0 4px 10px rgba(107, 114, 128, 0.3);
}

/* 加载态 */
.loading {
  padding: 24px 0;
  text-align: center;
  color: #6b7280;
  font-size: 13px;
}

/* 结果列表区域 */
.list {
  height: calc(100vh - 80px);
  padding-bottom: 16px;
}

/* 单条书籍卡片 */
.book-item {
  padding: 16px;
  margin-bottom: 12px;
  background-color: #ffffff;
  border-radius: 16px;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.02);
}

.book-content {
  width: 100%;
}

.book-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 8px;
}

.book-title {
  flex: 1;
  font-size: 18px;
  font-weight: 600;
  color: #111827;
  line-height: 1.4;
  margin-right: 12px;
}

.book-author {
  font-size: 14px;
  color: #6b7280;
  margin-bottom: 10px;
  display: block;
}

.book-intro {
  font-size: 14px;
  color: #4b5563;
  line-height: 1.6;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  overflow: hidden;
  text-overflow: ellipsis;
}

.book-action {
  flex-shrink: 0;
  padding: 6px 14px;
  background-color: #6b7280;
  border-radius: 12px;
  align-self: flex-start;
}

.add-btn-text {
  font-size: 12px;
  color: #ffffff;
  white-space: nowrap;
}
</style>
