<template>
    <view class="page">
      <view v-if="books.length === 0" class="empty">
        <text class="empty-text">书架空空如也</text>
        <text class="empty-hint">去搜索添加小说吧</text>
      </view>
  
      <scroll-view v-else scroll-y class="list">
        <view
          v-for="book in books"
          :key="book.id"
          class="book-card"
          @click="continueRead(book)"
        >
          <view class="book-info">
            <text class="book-title">{{ book.title }}</text>
            <text class="book-author">{{ book.author }}</text>
            <view v-if="book.lastChapter" class="book-progress">
              <text class="book-last">读到：{{ book.lastChapter }}</text>
              <text v-if="book.readProgress" class="book-progress-text">{{ book.readProgress }}%</text>
            </view>
          </view>
          <view class="book-actions">
            <view class="delete-btn" @click.stop="removeBook(book.id)">
              <text>删除</text>
            </view>
          </view>
        </view>
      </scroll-view>
      <global-tts-bar />
    </view>
  </template>
  
  <script setup>
  import { ref } from 'vue'
  import GlobalTtsBar from '@/components/global-tts-bar/global-tts-bar.vue'
  import { onLoad, onShow } from '@dcloudio/uni-app'
  
  const books = ref([])
  
  // 从本地存储加载书架
  const loadBookshelf = () => {
    try {
      const data = uni.getStorageSync('bookshelf') || '[]'
      books.value = JSON.parse(data)
    } catch (e) {
      console.error('加载书架失败', e)
      books.value = []
    }
  }
  
  // 页面首次加载时初始化
  onLoad(() => {
    loadBookshelf()
  })
  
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
  
  // 删除书籍
  const removeBook = (bookId) => {
    uni.showModal({
      title: '确认删除',
      content: '确定要从书架中移除这本书吗？',
      success: (res) => {
        if (res.confirm) {
          books.value = books.value.filter(b => b.id !== bookId)
          try {
            uni.setStorageSync('bookshelf', JSON.stringify(books.value))
            uni.showToast({ title: '已移除', icon: 'success' })
          } catch (e) {
            console.error('保存书架失败', e)
          }
        }
      }
    })
  }
  
  // 页面显示时刷新书架
  onShow(() => {
    loadBookshelf()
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
  
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: calc(100vh - 100px);
    padding: 40px 20px;
  }
  
  .empty-text {
    font-size: 16px;
    color: #6b7280;
    margin-bottom: 8px;
  }
  
  .empty-hint {
    font-size: 13px;
    color: #9ca3af;
  }
  
  .list {
    height: calc(100vh - 60px);
    padding-bottom: 16px;
  }
  
  .book-card {
    display: flex;
    align-items: center;
    padding: 14px;
    margin-bottom: 10px;
    background-color: #ffffff;
    border-radius: 16px;
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
    border: 1px solid rgba(15, 23, 42, 0.02);
  }
  
  .book-info {
    flex: 1;
  }
  
  .book-title {
    font-size: 17px;
    font-weight: 600;
    color: #111827;
    margin-bottom: 6px;
    display: block;
  }
  
  .book-author {
    font-size: 13px;
    color: #6b7280;
    margin-bottom: 4px;
    display: block;
  }
  
  .book-progress {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 4px;
  }
  
  .book-last {
    font-size: 12px;
    color: #9ca3af;
    flex: 1;
  }
  
  .book-progress-text {
    font-size: 12px;
    color: #6b7280;
    font-weight: 500;
    margin-left: 8px;
  }
  
  .book-actions {
    margin-left: 12px;
  }
  
  .delete-btn {
    padding: 6px 12px;
    background-color: #fee2e2;
    border-radius: 8px;
  }
  
  .delete-btn text {
    font-size: 13px;
    color: #dc2626;
  }
  </style>
