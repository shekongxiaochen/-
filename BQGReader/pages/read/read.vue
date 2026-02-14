<template>
    <view class="page">
      <view v-if="loading" class="loading">加载中...</view>
  
      <scroll-view v-else scroll-y class="content-scroll" :scroll-top="scrollTop" @scroll="onScroll">
        <view class="chapter-header">
          <text class="chapter-title">{{ title }}</text>
        </view>
        <text class="content-text">
          {{ content }}
        </text>
      </scroll-view>
      
      <view class="chapter-nav">
        <view class="nav-btn" :class="{ disabled: !hasPrevChapter }" @click="goPrevChapter">
          <text>上一章</text>
        </view>
        <view class="nav-btn" @click="goChapters">
          <text>目录</text>
        </view>
        <view class="nav-btn" :class="{ disabled: !hasNextChapter }" @click="goNextChapter">
          <text>下一章</text>
        </view>
      </view>
    </view>
  </template>
  
  <script setup>
  import { ref, computed } from 'vue'
  import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
  
  const bookId = ref('')
  const chapterNum = ref('')
  const title = ref('')
  const content = ref('')
  const loading = ref(false)
  const bookTitle = ref('')
  const bookAuthor = ref('')
  const chapters = ref([])
  const totalChapters = ref(0)
  const scrollTop = ref(0)
  const lastScrollTop = ref(0) // 上次阅读的滚动位置
  let saveTimer = null // 防抖定时器
  let scrollPositionTimer = null // 滚动位置恢复定时器
  let contentLoadTimer = null // 内容加载定时器
  
  onLoad((options) => {
    bookId.value = options.bookId || ''
    chapterNum.value = options.chapterNum || ''
    title.value = decodeURIComponent(options.title || '')
    bookTitle.value = decodeURIComponent(options.bookTitle || '')
    bookAuthor.value = decodeURIComponent(options.bookAuthor || '')
    if (bookId.value && chapterNum.value) {
      fetchChapters()
      // 加载上次的滚动位置
      loadScrollPosition()
      // 立即保存进度（确保从目录页跳转过来时进度立即更新）
      saveReadingProgress()
      fetchContent()
    }
  })
  
  // 获取章节列表
  const fetchChapters = () => {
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
        totalChapters.value = chapters.value.length
        // 获取章节列表后立即保存进度（确保进度百分比正确）
        saveReadingProgress()
      },
      fail: (err) => {
        console.error('获取章节列表失败', err)
      }
    })
  }
  
  // 滚动事件（带防抖保存）
  const onScroll = (e) => {
    scrollTop.value = e.detail.scrollTop
    // 防抖保存滚动位置（每2秒保存一次）
    if (saveTimer) {
      clearTimeout(saveTimer)
    }
    saveTimer = setTimeout(() => {
      saveScrollPosition()
      saveReadingProgress()
    }, 2000)
  }
  
  // 加载上次的滚动位置
  const loadScrollPosition = () => {
    try {
      const key = `scroll_${bookId.value}_${chapterNum.value}`
      const saved = uni.getStorageSync(key)
      if (saved) {
        lastScrollTop.value = parseInt(saved) || 0
        // 延迟设置滚动位置，等待内容加载完成
        if (scrollPositionTimer) {
          clearTimeout(scrollPositionTimer)
        }
        scrollPositionTimer = setTimeout(() => {
          scrollTop.value = lastScrollTop.value
          scrollPositionTimer = null
        }, 500)
      }
    } catch (e) {
      console.error('加载滚动位置失败', e)
    }
  }
  
  // 保存滚动位置
  const saveScrollPosition = () => {
    try {
      const key = `scroll_${bookId.value}_${chapterNum.value}`
      uni.setStorageSync(key, scrollTop.value.toString())
      // 定期清理旧的滚动位置数据，防止内存堆积
      // 只保留最近50个章节的滚动位置
      cleanupOldScrollPositions()
    } catch (e) {
      console.error('保存滚动位置失败', e)
    }
  }
  
  // 清理旧的滚动位置数据，防止本地存储无限增长
  const cleanupOldScrollPositions = () => {
    try {
      // 获取所有本地存储的key
      const storageInfo = uni.getStorageInfoSync()
      const scrollKeys = storageInfo.keys.filter(key => key.startsWith('scroll_'))
      
      // 如果滚动位置数据超过50个，清理最旧的
      if (scrollKeys.length > 50) {
        // 按时间戳排序（这里简化处理，按key排序后删除最旧的）
        // 实际应该按访问时间排序，但为了简化，我们按数量限制
        const keysToDelete = scrollKeys.slice(0, scrollKeys.length - 50)
        keysToDelete.forEach(key => {
          try {
            uni.removeStorageSync(key)
          } catch (e) {
            // 忽略删除失败的情况
          }
        })
      }
    } catch (e) {
      // 清理失败不影响主流程
      console.warn('清理旧滚动位置数据失败', e)
    }
  }
  
  // 计算是否有上一章/下一章
  const hasPrevChapter = computed(() => {
    return parseInt(chapterNum.value) > 1
  })
  
  const hasNextChapter = computed(() => {
    return parseInt(chapterNum.value) < totalChapters.value
  })
  
  // 上一章
  const goPrevChapter = () => {
    if (!hasPrevChapter.value) return
    const prevNum = parseInt(chapterNum.value) - 1
    const prevChapter = chapters.value.find(c => c.index === prevNum)
    if (prevChapter) {
      const ctitle = encodeURIComponent(prevChapter.title || '')
      const btitle = encodeURIComponent(bookTitle.value || '')
      const bauthor = encodeURIComponent(bookAuthor.value || '')
      uni.redirectTo({
        url: `/pages/read/read?bookId=${bookId.value}&chapterNum=${prevNum}&title=${ctitle}&bookTitle=${btitle}&bookAuthor=${bauthor}`
      })
    }
  }
  
  // 下一章
  const goNextChapter = () => {
    if (!hasNextChapter.value) {
      uni.showToast({ title: '已经是最后一章了', icon: 'none' })
      return
    }
    const nextNum = parseInt(chapterNum.value) + 1
    const nextChapter = chapters.value.find(c => c.index === nextNum)
    if (nextChapter) {
      const ctitle = encodeURIComponent(nextChapter.title || '')
      const btitle = encodeURIComponent(bookTitle.value || '')
      const bauthor = encodeURIComponent(bookAuthor.value || '')
      uni.redirectTo({
        url: `/pages/read/read?bookId=${bookId.value}&chapterNum=${nextNum}&title=${ctitle}&bookTitle=${btitle}&bookAuthor=${bauthor}`
      })
    }
  }
  
  // 跳转到目录
  const goChapters = () => {
    const btitle = encodeURIComponent(bookTitle.value || '')
    const bauthor = encodeURIComponent(bookAuthor.value || '')
    uni.navigateTo({
      url: `/pages/chapters/chapters?bookId=${bookId.value}&title=${btitle}&author=${bauthor}`
    })
  }
  
  // 页面显示时也保存进度（防止用户切换应用后回来）
  onShow(() => {
    if (bookId.value && chapterNum.value) {
      saveScrollPosition()
      saveReadingProgress()
    }
  })
  
  // 页面隐藏时保存进度
  onHide(() => {
    if (bookId.value && chapterNum.value) {
      saveScrollPosition()
      saveReadingProgress()
    }
    // 清除所有定时器
    cleanupTimers()
  })
  
  // 页面卸载时清理所有资源
  onUnload(() => {
    // 保存当前进度
    if (bookId.value && chapterNum.value) {
      saveScrollPosition()
      saveReadingProgress()
    }
    // 清理所有定时器
    cleanupTimers()
    // 清理响应式数据引用
    content.value = ''
    chapters.value = []
  })
  
  // 清理所有定时器
  const cleanupTimers = () => {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    if (scrollPositionTimer) {
      clearTimeout(scrollPositionTimer)
      scrollPositionTimer = null
    }
    if (contentLoadTimer) {
      clearTimeout(contentLoadTimer)
      contentLoadTimer = null
    }
  }
  
  // 保存阅读进度到书架
  const saveReadingProgress = () => {
    try {
      const data = uni.getStorageSync('bookshelf') || '[]'
      const books = JSON.parse(data)
      const index = books.findIndex(b => b.id === bookId.value)
      
      if (index !== -1) {
        // 更新阅读进度
        books[index].lastChapter = title.value
        books[index].lastChapterNum = chapterNum.value
        books[index].lastReadTime = Date.now()
        // 计算阅读进度百分比
        if (totalChapters.value > 0) {
          const progress = Math.round((parseInt(chapterNum.value) / totalChapters.value) * 100)
          books[index].readProgress = progress
        }
        uni.setStorageSync('bookshelf', JSON.stringify(books))
      }
    } catch (e) {
      console.error('保存阅读进度失败', e)
    }
  }
  
  const fetchContent = () => {
    loading.value = true
    uni.request({
      url: 'https://apibi.cc/api/chapter',
      method: 'GET',
      data: {
        id: bookId.value,
        chapterid: chapterNum.value
      },
      success: (res) => {
        let txt = res.data && res.data.txt ? res.data.txt : ''

        // 简单清洗：去掉常见的水印/域名垃圾字段
        const patterns = [
          /mdxs8[◆◇＊\*]?cc/gi,
          /xiaojinyu8[☆★＊\*]?cc/gi,
          /mdxs8/gi,
          /xiaojinyu8/gi,
          /xiao\s*jinyu8/gi,
          /([a-z0-9]+\s*[◆◇☆★\*]+\s*[a-z0-9]+)/gi
        ]
        patterns.forEach(reg => {
          txt = txt.replace(reg, '')
        })

        // 如果中间留下多余空格/空行，可以再简单处理一下
        txt = txt
          .replace(/[ \t]+/g, ' ')
          .replace(/\n{3,}/g, '\n\n')

        content.value = txt
        // 内容加载完成后恢复滚动位置并保存进度
        if (contentLoadTimer) {
          clearTimeout(contentLoadTimer)
        }
        contentLoadTimer = setTimeout(() => {
          if (lastScrollTop.value > 0) {
            scrollTop.value = lastScrollTop.value
          }
          saveReadingProgress()
          contentLoadTimer = null
        }, 300)
      },
      fail: (err) => {
        console.error('获取内容失败', err)
        uni.showToast({ title: '获取内容失败', icon: 'none' })
      },
      complete: () => {
        loading.value = false
      }
    })
  }
  </script>
  
  <style scoped>
.page {
  flex: 1;
  /* 柔和的纸张背景色 */
  background-color: #fdf6ec;
  width: 100%;
  box-sizing: border-box;
  overflow-x: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "PingFang SC",
    "Helvetica Neue", Arial, sans-serif;
  /* 适配不同设备 */
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

/* 加载态 */
.loading {
  padding: 24px 0;
  text-align: center;
  color: #6b7280;
  font-size: 13px;
}

/* 正文滚动区域 */
.content-scroll {
  flex: 1;
  width: 100%;
  box-sizing: border-box;
  overflow-x: hidden;
  /* 适配不同设备的安全区域，为底部按钮留出空间 */
  padding-bottom: calc(52px + env(safe-area-inset-bottom));
}

/* 标题区 */
.chapter-header {
  padding: 10px 18px 4px;
  margin: 0;
  background-color: transparent;
}

.chapter-title {
  font-size: 17px;
  font-weight: 600;
  text-align: center;
  color: #111827;
  line-height: 1.3;
}

/* 正文文字：适合长时间阅读 */
.content-text {
  font-size: 17px;
  line-height: 1.9;
  color: #1f2933;
  white-space: pre-wrap;
  display: block;
  padding: 0 18px 20px;
  margin-top: 0;
  box-sizing: border-box;
  /* 适配不同设备的文字大小 */
  word-break: break-word;
}

/* 章节导航栏 */
.chapter-nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding: 8px 12px;
  padding-bottom: calc(8px + env(safe-area-inset-bottom));
  background-color: #ffffff;
  border-top: 1px solid #e5e7eb;
  box-shadow: 0 -2px 10px rgba(15, 23, 42, 0.05);
  z-index: 100;
  /* 适配不同设备的安全区域 */
}

.nav-btn {
  flex: 1;
  padding: 6px 10px;
  margin: 0 3px;
  background-color: #6b7280;
  border-radius: 8px;
  text-align: center;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 36px;
}

.nav-btn text {
  font-size: 13px;
  color: #ffffff;
  font-weight: 500;
}

.nav-btn.disabled {
  background-color: #d1d5db;
  opacity: 0.6;
}

.nav-btn.disabled text {
  color: #9ca3af;
}
</style>
