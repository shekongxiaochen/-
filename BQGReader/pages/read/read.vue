<!--
  阅读页 read.vue
  - 正文展示、翻页（左/右点击、滑动手势）
  - 目录、字号、夜间模式、全屏
  - 章节加载与缓存、阅读进度持久化
-->
<template>
    <view :class="['page', { 'night-mode': isNightMode }]">
      <view v-if="loading" class="loading">加载中...</view>
  
      <view v-else class="content-container">
        <!-- 顶部预留出状态栏高度的空白区域，背景与页面一致 -->
        <view class="status-bar-spacer" :style="{ height: statusBarHeight + 'px' }"></view>

        <view class="page-content" :style="{ height: pageHeight + 'px' }">
          <view class="content-wrapper" :class="{ 'page-transition': isPageTransitioning }">
            <!-- 章节标题 + 夜间按钮 同一行 -->
            <view class="chapter-header-row">
              <view class="chapter-title-small">{{ currentChapterTitle }}</view>
              <view class="top-btn" @click.stop="toggleNightMode">
                <text>{{ isNightMode ? '日间' : '夜间' }}</text>
              </view>
            </view>
            <text class="content-text" :style="{ fontSize: readerFontSize + 'px' }">{{ currentPageContent }}</text>

            <!-- 左下角时间（不占正文布局，覆盖在内容盒子里） -->
            <view class="read-clock">
              <text class="read-clock-text">{{ currentTime }}</text>
            </view>
          </view>
        </view>
        
        <!-- 左中右三个点击区域 -->
        <view class="click-area left-area" @touchstart="touchHandlers.onTouchStart" @touchmove="touchHandlers.onTouchMove" @touchend="touchHandlers.onLeftTouchEnd"></view>
        <view class="click-area center-area" @touchstart="touchHandlers.onTouchStart" @touchmove="touchHandlers.onTouchMove" @touchend="touchHandlers.onCenterTouchEnd"></view>
        <view class="click-area right-area" @touchstart="touchHandlers.onTouchStart" @touchmove="touchHandlers.onTouchMove" @touchend="touchHandlers.onRightTouchEnd"></view>
      </view>
      
      <!-- 底部弹出菜单 -->
      <view class="bottom-menu" v-if="showMenu" @click.stop>
        <view class="menu-overlay" @click="closeMenu"></view>
        <!-- 顶部返回 + 书名栏（随菜单一起出现，背景延伸进系统状态栏区域，文字避开状态栏） -->
        <view class="top-menu-bar" :style="{ paddingTop: statusBarHeight + 'px' }">
          <view class="top-menu-back" @click.stop="goBack">
            <text class="top-menu-back-arrow">←</text>
          </view>
          <view class="top-menu-title">
            <text class="top-menu-title-text">{{ bookTitle }}</text>
          </view>
        </view>
        <view class="menu-content">
          <!-- 下排功能按钮，模仿阅读器底部工具栏布局 -->
          <view class="menu-row">
            <view class="menu-item" @click="goChapters">
              <text class="menu-item-label">目录</text>
            </view>
            <view class="menu-item" @click="openFontSizeSheet">
              <text class="menu-item-label">字号</text>
            </view>
          </view>
        </view>
      </view>
    </view>
  </template>
  
  <script setup>
  import { ref } from 'vue'
  import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
  import { formatParagraphs } from '@/utils/reader/paragraphFormat.js'
  import { paginateContent as paginateContentImpl } from '@/utils/reader/pagination.js'
  import { enterFullscreenReading, exitFullscreenReading } from '@/utils/reader/fullscreen.js'
  import { loadLocalChapterCache, saveLocalChapterCache } from '@/utils/reader/chapterCache.js'
  import { cleanChapterContent } from '@/utils/reader/contentClean.js'
  import {
    loadPageIndex as loadPageIndexImpl,
    savePageIndex as savePageIndexImpl,
    saveReadingProgress as saveReadingProgressImpl
  } from '@/utils/reader/readerStorage.js'
  import { fetchChapterList, fetchChapterContent } from '@/utils/reader/chapterApi.js'
  import { createTouchHandlers } from '@/utils/reader/touchHandler.js'
  
  const bookId = ref('')
  const currentChapterNum = ref('') // 当前章节号
  const currentChapterTitle = ref('') // 当前章节标题
  const loading = ref(false)
  const bookTitle = ref('')
  const bookAuthor = ref('')
  const chapters = ref([])
  const totalChapters = ref(0)
  // 阅读字号（可调整）
  const readerFontSize = ref(17)
  // 夜间模式
  const isNightMode = ref(false)
  // 是否已经用本地缓存/已有内容渲染过（用于避免每次进来都显示“加载中”遮住内容）
  const hasDisplayedContent = ref(false)
  // 左下角时钟
  const currentTime = ref('')
  let clockTimer = null
  
  // 分页相关
  const currentPageIndex = ref(0) // 当前页索引（在当前章节内）
  const totalPages = ref(0) // 当前章节总页数
  const currentPageContent = ref('') // 当前页显示的内容
  const pageHeight = ref(0) // 每页的高度（扣掉顶部预留区和底部安全区）
  const statusBarHeight = ref(0) // 顶部预留给状态栏的高度
  const showMenu = ref(false) // 是否显示底部菜单
  const isPageTransitioning = ref(false) // 是否正在翻页动画中
  
  // 章节缓存（滑动窗口，最多3章）
  const chapterCache = ref({}) // { chapterNum: { content, pages, pageIndex } }
  const cacheWindow = ref({ prev: null, current: null, next: null }) // 缓存窗口
  
  let systemInfo = null
  
  onLoad((options) => {
    bookId.value = options.bookId || ''
    currentChapterNum.value = options.chapterNum || ''
    currentChapterTitle.value = decodeURIComponent(options.title || '')
    bookTitle.value = decodeURIComponent(options.bookTitle || '')
    bookAuthor.value = decodeURIComponent(options.bookAuthor || '')
    
    // 获取系统信息，计算页面高度
    systemInfo = uni.getSystemInfoSync()
    calculatePageHeight()
    // 加载已保存的字号
    try {
      const savedFontSize = uni.getStorageSync('reader_fontSize')
      if (savedFontSize !== null && savedFontSize !== undefined && savedFontSize !== '') {
        const parsed = parseInt(savedFontSize)
        if (!isNaN(parsed) && parsed > 10 && parsed < 40) {
          readerFontSize.value = parsed
        }
      }
    } catch (e) {
      console.error('加载字号失败', e)
    }
    // 加载夜间模式开关
    try {
      const night = uni.getStorageSync('reader_nightMode')
      if (night === '1') {
        isNightMode.value = true
      } else if (night === '0') {
        isNightMode.value = false
      }
    } catch (e) {
      console.error('加载夜间模式失败', e)
    }
    
    if (bookId.value && currentChapterNum.value) {
      // 先尝试从本地缓存直接渲染，减少首次等待
      tryDisplayFromLocalCache()
      fetchChapters()
    }
  })

  const pad2 = (n) => String(n).padStart(2, '0')
  const updateClock = () => {
    const d = new Date()
    currentTime.value = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  }

  // 分页包装：传入当前屏幕/字号
  const paginateContent = (text) =>
    paginateContentImpl(text, {
      systemInfo,
      pageHeight: pageHeight.value,
      fontSize: readerFontSize.value || 17
    })

  // 从本地缓存预热某一章到内存缓存（chapterCache），用于跨章秒开
  const primeChapterFromLocalCache = (chapterNum) => {
    if (!chapterNum || !bookId.value) return false
    if (chapterCache.value[chapterNum] && chapterCache.value[chapterNum].pages?.length) {
      return true
    }

    const local = loadLocalChapterCache(bookId.value, chapterNum)
    if (!local || !local.content) return false

    const pages = paginateContent(local.content)
    const savedPageIndex = loadPageIndexImpl(bookId.value, chapterNum)
    let fixedPageIndex = savedPageIndex
    if (!Number.isFinite(fixedPageIndex) || fixedPageIndex < 0) {
      fixedPageIndex = 0
    }
    if (pages.length > 0 && fixedPageIndex > pages.length - 1) {
      fixedPageIndex = pages.length - 1
    }

    // 章节标题优先使用目录里的（如果已加载），否则退回本地缓存里的
    const chapter = chapters.value.find(c => c.index === chapterNum)
    const chapterTitle = chapter ? chapter.title : (local.title || '')

    chapterCache.value[chapterNum] = {
      content: local.content,
      pages,
      pageIndex: fixedPageIndex,
      title: chapterTitle
    }
    return true
  }

  // 尝试从本地缓存直接展示当前章节（无需等待网络）
  const tryDisplayFromLocalCache = () => {
    const chapterNum = parseInt(currentChapterNum.value)
    if (!bookId.value || !chapterNum) return

    // 提前设置 current，避免 displayCurrentChapter 取不到
    cacheWindow.value = {
      prev: null,
      current: chapterNum,
      next: null
    }

    const ok = primeChapterFromLocalCache(chapterNum)
    if (!ok) return

    // 优先使用路由带入的标题
    if (chapterCache.value[chapterNum]) {
      chapterCache.value[chapterNum].title =
        currentChapterTitle.value || chapterCache.value[chapterNum].title
    }

    displayCurrentChapter()
    hasDisplayedContent.value = true
  }
  
  // 计算每页的高度（不包含底部导航栏，因为已经删除了）
  const calculatePageHeight = () => {
    if (!systemInfo) {
      systemInfo = uni.getSystemInfoSync()
    }
    const safeAreaBottom = systemInfo.safeAreaInsets ? systemInfo.safeAreaInsets.bottom : 0
    // 顶部预留高度：优先使用 statusBarHeight，其次使用 safeAreaInsets.top
    const topSafe =
      (typeof systemInfo.statusBarHeight === 'number'
        ? systemInfo.statusBarHeight
        : systemInfo.safeAreaInsets
        ? systemInfo.safeAreaInsets.top || 0
        : 0) || 0
    statusBarHeight.value = topSafe
    // 计算可用高度：屏幕高度 - 顶部预留区 - 底部安全区域
    pageHeight.value = systemInfo.windowHeight - safeAreaBottom - topSafe
  }
  
  // 初始化缓存窗口
  const initCacheWindow = () => {
    const currentNum = parseInt(currentChapterNum.value)
    const prevNum = currentNum > 1 ? currentNum - 1 : null
    const nextNum = currentNum < totalChapters.value ? currentNum + 1 : null
    
    cacheWindow.value = {
      prev: prevNum,
      current: currentNum,
      next: nextNum
    }

    // 先用本地缓存预热当前/前/后章节，保证跨章时尽量“秒开”
    primeChapterFromLocalCache(currentNum)
    if (prevNum) primeChapterFromLocalCache(prevNum)
    if (nextNum) primeChapterFromLocalCache(nextNum)
    
    // 加载缓存窗口内的所有章节
    loadCacheWindow()
  }
  
  // 加载缓存窗口内的章节
  const loadCacheWindow = async () => {
    // 如果已经用本地缓存展示过内容，就不要再用“加载中”遮住阅读页面
    const shouldShowLoading = !hasDisplayedContent.value
    if (shouldShowLoading) {
      loading.value = true
    }
    
    const loadPromises = []
    
    // 加载当前章：即使本地已有缓存，也强制刷新一次，确保内容最新
    if (cacheWindow.value.current) {
      loadPromises.push(loadChapter(cacheWindow.value.current, { forceRefresh: true }))
    }
    
    // 加载上一章（如果存在且未缓存）
    if (cacheWindow.value.prev && !chapterCache.value[cacheWindow.value.prev]) {
      loadPromises.push(loadChapter(cacheWindow.value.prev))
    }
    
    // 加载下一章（如果存在且未缓存）
    if (cacheWindow.value.next && !chapterCache.value[cacheWindow.value.next]) {
      loadPromises.push(loadChapter(cacheWindow.value.next))
    }
    
    try {
      await Promise.all(loadPromises)
      // 加载完成后，显示当前章节
      displayCurrentChapter()
    } catch (error) {
      console.error('加载章节失败', error)
      uni.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      if (shouldShowLoading) {
        loading.value = false
      }
    }
  }
  
  // 加载单个章节
  const loadChapter = (chapterNum, options = {}) => {
    return fetchChapterContent(bookId.value, chapterNum)
      .then((rawTxt) => {
        let txt = rawTxt || ''
        txt = cleanChapterContent(txt)
        txt = formatParagraphs(txt)
        const pages = paginateContent(txt)
        const chapter = chapters.value.find((c) => c.index === chapterNum)
        const chapterTitle = chapter ? chapter.title : ''
        const isCurrentChapter = cacheWindow.value.current === chapterNum
        const basePageIndex = isCurrentChapter ? currentPageIndex.value : loadPageIndexImpl(bookId.value, chapterNum)
        let fixedPageIndex = basePageIndex
        if (!Number.isFinite(fixedPageIndex) || fixedPageIndex < 0) fixedPageIndex = 0
        if (pages.length > 0 && fixedPageIndex > pages.length - 1) fixedPageIndex = pages.length - 1

        chapterCache.value[chapterNum] = {
          content: txt,
          pages,
          pageIndex: fixedPageIndex,
          title: chapterTitle
        }
        saveLocalChapterCache(bookId.value, chapterNum, txt, chapterTitle)
      })
      .catch((err) => {
        console.error('获取章节内容失败', err)
        throw err
      })
  }
  
  // 重新按照当前字号为所有已缓存章节重新分页
  const recalcPagesForAllCachedChapters = () => {
    const cache = chapterCache.value
    const keys = Object.keys(cache)
    keys.forEach((key) => {
      const numKey = Number(key)
      const cached = cache[numKey]
      if (!cached || !cached.content) return
      const newPages = paginateContent(cached.content)
      let newIndex = cached.pageIndex || 0
      if (newPages.length === 0) {
        cached.pages = ['']
        cached.pageIndex = 0
        return
      }
      if (newIndex < 0) newIndex = 0
      if (newIndex > newPages.length - 1) {
        newIndex = newPages.length - 1
      }
      cached.pages = newPages
      cached.pageIndex = newIndex
    })
    // 重新展示当前章节
    displayCurrentChapter()
  }

  // 打开字号选择菜单
  const openFontSizeSheet = () => {
    const sizeOptions = [15, 17, 19, 21]
    const labels = ['小', '中', '大', '特大'].map((label, idx) => {
      return `${label}（${sizeOptions[idx]}px）`
    })

    uni.showActionSheet({
      itemList: labels,
      success: (res) => {
        const index = res.tapIndex
        if (index >= 0 && index < sizeOptions.length) {
          const newSize = sizeOptions[index]
          if (newSize !== readerFontSize.value) {
            readerFontSize.value = newSize
            try {
              uni.setStorageSync('reader_fontSize', String(newSize))
            } catch (e) {
              console.error('保存字号失败', e)
            }
            // 按新字号重新分页
            recalcPagesForAllCachedChapters()
          }
        }
      }
    })
  }

  // 打开/关闭菜单时同步切换系统栏显示
  const openMenu = () => {
    showMenu.value = true
    exitFullscreenReading()
  }

  const closeMenu = () => {
    showMenu.value = false
    enterFullscreenReading()
  }

  // 返回上一页/书架
  const goBack = () => {
    try {
      uni.navigateBack()
    } catch (e) {
      console.error('返回失败', e)
    }
  }

  // 切换夜间/日间模式
  const toggleNightMode = () => {
    isNightMode.value = !isNightMode.value
    try {
      uni.setStorageSync('reader_nightMode', isNightMode.value ? '1' : '0')
    } catch (e) {
      console.error('保存夜间模式失败', e)
    }
  }

  // 显示当前章节
  const displayCurrentChapter = () => {
    const chapterNum = cacheWindow.value.current
    const cached = chapterCache.value[chapterNum]
    
    if (!cached) {
      return
    }
    
    currentChapterTitle.value = cached.title
    totalPages.value = cached.pages.length

    // 旧版本可能保存了越界页码；分页算法变化时也可能导致越界，这里统一修正
    let fixedIndex = cached.pageIndex
    if (!Number.isFinite(fixedIndex) || fixedIndex < 0) {
      fixedIndex = 0
    }
    if (cached.pages.length > 0 && fixedIndex > cached.pages.length - 1) {
      fixedIndex = cached.pages.length - 1
    }
    currentPageIndex.value = fixedIndex
    cached.pageIndex = fixedIndex
    
    if (cached.pages.length > 0 && currentPageIndex.value >= 0 && currentPageIndex.value < cached.pages.length) {
      currentPageContent.value = cached.pages[currentPageIndex.value]
    } else {
      currentPageContent.value = ''
    }
    
    // 保存进度
    savePageIndex()
    saveReadingProgress()
  }
  
  // 滑动窗口：移动到下一章
  const slideWindowToNext = (skipDisplay = false) => {
    const oldPrev = cacheWindow.value.prev
    const oldCurrent = cacheWindow.value.current
    const oldNext = cacheWindow.value.next
    
    // 释放旧的上一章缓存
    if (oldPrev && chapterCache.value[oldPrev]) {
      delete chapterCache.value[oldPrev]
    }
    
    // 窗口向前滑动
    cacheWindow.value = {
      prev: oldCurrent,
      current: oldNext,
      next: oldNext && oldNext < totalChapters.value ? oldNext + 1 : null
    }

    // 先从本地缓存预热“新当前章”，保证跨章秒开
    if (cacheWindow.value.current) {
      primeChapterFromLocalCache(cacheWindow.value.current)
    }
    // 也预热新的下一章（如果有）
    if (cacheWindow.value.next) {
      primeChapterFromLocalCache(cacheWindow.value.next)
    }

    // 如果已经有本地缓存可用，先直接展示（不等网络）
    if (!skipDisplay) {
      displayCurrentChapter()
    }
    
    // 后台刷新当前章与下一章（如果存在），保持最新；不阻塞“秒开”
    const currentNum = cacheWindow.value.current
    const nextNum = cacheWindow.value.next

    const refreshPromises = []
    if (currentNum) {
      refreshPromises.push(loadChapter(currentNum, { forceRefresh: true }))
    }
    if (nextNum) {
      refreshPromises.push(loadChapter(nextNum, { forceRefresh: true }))
    }

    // 如果当前章已经有内容（来自本地缓存），立即 resolve；
    // 否则只能等待网络回来才能继续（例如 goNextPage 需要 pages）
    if (currentNum && chapterCache.value[currentNum]?.pages?.length) {
      Promise.all(refreshPromises).catch(() => {})
      return Promise.resolve()
    }

    return Promise.all(refreshPromises).then(() => {})
  }
  
  // 滑动窗口：移动到上一章
  const slideWindowToPrev = (skipDisplay = false) => {
    const oldPrev = cacheWindow.value.prev
    const oldCurrent = cacheWindow.value.current
    const oldNext = cacheWindow.value.next
    
    // 释放旧的下一章缓存
    if (oldNext && chapterCache.value[oldNext]) {
      delete chapterCache.value[oldNext]
    }
    
    // 窗口向后滑动
    cacheWindow.value = {
      prev: oldPrev && oldPrev > 1 ? oldPrev - 1 : null,
      current: oldPrev,
      next: oldCurrent
    }

    // 先从本地缓存预热“新当前章”，保证跨章秒开
    if (cacheWindow.value.current) {
      primeChapterFromLocalCache(cacheWindow.value.current)
    }
    // 也预热新的上一章（如果有）
    if (cacheWindow.value.prev) {
      primeChapterFromLocalCache(cacheWindow.value.prev)
    }

    // 如果已经有本地缓存可用，先直接展示（不等网络）
    if (!skipDisplay) {
      displayCurrentChapter()
    }
    
    // 后台刷新当前章与上一章（如果存在），保持最新；不阻塞“秒开”
    const currentNum = cacheWindow.value.current
    const prevNum = cacheWindow.value.prev

    const refreshPromises = []
    if (currentNum) {
      refreshPromises.push(loadChapter(currentNum, { forceRefresh: true }))
    }
    if (prevNum) {
      refreshPromises.push(loadChapter(prevNum, { forceRefresh: true }))
    }

    // 如果当前章已经有内容（来自本地缓存），立即 resolve；
    // 否则只能等待网络回来才能继续（例如 goPrevPage 需要 pages）
    if (currentNum && chapterCache.value[currentNum]?.pages?.length) {
      Promise.all(refreshPromises).catch(() => {})
      return Promise.resolve()
    }

    return Promise.all(refreshPromises).then(() => {})
  }
  
  // 获取章节列表
  const fetchChapters = () => {
    fetchChapterList(bookId.value).then(({ list }) => {
      chapters.value = list.map((t, i) => ({ title: t, index: i + 1 }))
      totalChapters.value = chapters.value.length
      initCacheWindow()
    }).catch((err) => {
      console.error('获取章节列表失败', err)
    })
  }

  // 保存当前页索引（封装调用）
  const savePageIndex = () => {
    const chapterNum = cacheWindow.value.current
    if (!chapterNum) return
    savePageIndexImpl(bookId.value, chapterNum, currentPageIndex.value)
    if (chapterCache.value[chapterNum]) {
      chapterCache.value[chapterNum].pageIndex = currentPageIndex.value
    }
  }

  // 保存阅读进度（封装调用）
  const saveReadingProgress = () => {
    const chapterNum = cacheWindow.value.current
    const cached = chapterCache.value[chapterNum]
    if (!chapterNum || !cached) return
    saveReadingProgressImpl(bookId.value, {
      chapterNum,
      chapterTitle: cached.title,
      totalChapters: totalChapters.value
    })
  }
  
  // 上一页（同一章节内，或跨章节）
  const goPrevPage = () => {
    if (isPageTransitioning.value) return // 如果正在动画中，不响应
    
    const chapterNum = cacheWindow.value.current
    const cached = chapterCache.value[chapterNum]
    
    if (!cached) return
    
    // 开始翻页动画
    isPageTransitioning.value = true
    
    if (currentPageIndex.value > 0) {
      // 同一章节内的上一页
      setTimeout(() => {
        currentPageIndex.value--
        currentPageContent.value = cached.pages[currentPageIndex.value]
        savePageIndex()
        saveReadingProgress()
        // 结束动画
        setTimeout(() => {
          isPageTransitioning.value = false
        }, 50)
      }, 150)
    } else {
      // 当前章节第一页，跳转到上一章的最后一页
      if (cacheWindow.value.prev) {
        setTimeout(() => {
          slideWindowToPrev(true).then(() => {
            // 窗口滑动完成后，跳转到上一章的最后一页
            const prevCached = chapterCache.value[cacheWindow.value.current]
            if (prevCached && prevCached.pages.length > 0) {
              currentPageIndex.value = prevCached.pages.length - 1
              currentPageContent.value = prevCached.pages[currentPageIndex.value]
              totalPages.value = prevCached.pages.length
              currentChapterTitle.value = prevCached.title
              savePageIndex()
              saveReadingProgress()
            }
            // 结束动画
            setTimeout(() => {
              isPageTransitioning.value = false
            }, 50)
          })
        }, 150)
      } else {
        isPageTransitioning.value = false
        uni.showToast({ title: '已经是第一章第一页了', icon: 'none', duration: 1000 })
      }
    }
  }
  
  // 下一页（同一章节内，或跨章节）
  const goNextPage = () => {
    if (isPageTransitioning.value) return // 如果正在动画中，不响应
    
    const chapterNum = cacheWindow.value.current
    const cached = chapterCache.value[chapterNum]
    
    if (!cached) return
    
    // 开始翻页动画
    isPageTransitioning.value = true
    
    if (currentPageIndex.value < cached.pages.length - 1) {
      // 同一章节内的下一页
      setTimeout(() => {
        currentPageIndex.value++
        currentPageContent.value = cached.pages[currentPageIndex.value]
        savePageIndex()
        saveReadingProgress()
        // 结束动画
        setTimeout(() => {
          isPageTransitioning.value = false
        }, 50)
      }, 150)
    } else {
      // 当前章节最后一页，跳转到下一章的第一页
      if (cacheWindow.value.next) {
        setTimeout(() => {
          slideWindowToNext(true).then(() => {
            // 窗口滑动完成后，跳转到下一章的第一页
            const nextCached = chapterCache.value[cacheWindow.value.current]
            if (nextCached && nextCached.pages.length > 0) {
              currentPageIndex.value = 0
              currentPageContent.value = nextCached.pages[0]
              totalPages.value = nextCached.pages.length
              currentChapterTitle.value = nextCached.title
              savePageIndex()
              saveReadingProgress()
            }
            // 结束动画
            setTimeout(() => {
              isPageTransitioning.value = false
            }, 50)
          })
        }, 150)
      } else {
        isPageTransitioning.value = false
        uni.showToast({ title: '已经是最后一章最后一页了', icon: 'none', duration: 1000 })
      }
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
  
  // 触摸/滑动手势（左：上一页，中：菜单，右：下一页）
  const touchHandlers = createTouchHandlers({
    onPrevPage: goPrevPage,
    onNextPage: goNextPage,
    onOpenMenu: openMenu
  })
  
  // 页面显示时：进入全屏阅读、隐藏底部 tabBar + 保存进度
  onShow(() => {
    enterFullscreenReading()

    // 启动时钟
    updateClock()
    if (clockTimer) {
      clearInterval(clockTimer)
    }
    clockTimer = setInterval(updateClock, 1000)

    // 隐藏全局 tabBar（如果存在），避免占用底部空间
    try {
      uni.hideTabBar({ animation: false })
    } catch (e) {
      console.error('隐藏 tabBar 失败', e)
    }

    if (bookId.value && cacheWindow.value.current) {
      savePageIndex()
      saveReadingProgress()
    }
  })
  
  // 页面隐藏时：退出全屏、恢复 tabBar + 保存进度
  onHide(() => {
    exitFullscreenReading()

    if (clockTimer) {
      clearInterval(clockTimer)
      clockTimer = null
    }

    try {
      uni.showTabBar({ animation: false })
    } catch (e) {
      console.error('显示 tabBar 失败', e)
    }

    if (bookId.value && cacheWindow.value.current) {
      savePageIndex()
      saveReadingProgress()
    }
  })
  
  // 页面卸载时清理所有资源
  onUnload(() => {
    exitFullscreenReading()

    if (clockTimer) {
      clearInterval(clockTimer)
      clockTimer = null
    }

    try {
      uni.showTabBar({ animation: false })
    } catch (e) {
      console.error('显示 tabBar 失败', e)
    }

    // 保存当前进度
    if (bookId.value && cacheWindow.value.current) {
      savePageIndex()
      saveReadingProgress()
    }
    // 清理缓存（释放内存）
    chapterCache.value = {}
    cacheWindow.value = { prev: null, current: null, next: null }
  })
  </script>
  
  <style scoped src="./read.css"></style>
