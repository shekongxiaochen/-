<!--
  阅读页 read.vue
  - 正文展示、翻页（左/右点击、滑动手势）
  - 目录、字号、夜间模式、全屏
  - 章节加载与缓存、阅读进度持久化
-->
<template>
    <view :class="['page', { 'night-mode': isNightMode, 'page-picker-open': showPagePicker }]">
      <view v-if="loading" class="loading">加载中...</view>
  
      <view v-else class="content-container">
        <!-- 顶部预留出状态栏高度的空白区域，背景与页面一致 -->
        <view class="status-bar-spacer" :style="{ height: statusBarHeight + 'px' }"></view>

        <view class="page-content" :style="{ height: pageHeight + 'px' }">
          <view class="content-wrapper" :class="{ 'page-transition': isPageTransitioning }">
            <!-- 章节标题 + 夜间按钮 同一行；第一页时标题字号较大 -->
            <view class="chapter-header-row">
              <view :class="['chapter-title-small', { 'chapter-title-first-page': currentPageIndex === 0 }]">{{ currentChapterTitle }}</view>
              <view class="top-btn" @click.stop="toggleNightMode">
                <text>{{ isNightMode ? '日间' : '夜间' }}</text>
              </view>
            </view>
            <text class="content-text" :style="{ fontSize: readerFontSize + 'px' }">{{ currentPageContent }}</text>

            <!-- 左下角时间（不占正文布局，覆盖在内容盒子里） -->
            <view class="read-clock">            <text class="read-clock-text">{{ currentTime }}</text>
            </view>
            <!-- 右下角页数：当前页/本章总页数 -->
            <view class="read-page-indicator">
              <text class="read-page-indicator-text">{{ (currentPageIndex + 1) }}/{{ totalPages || 1 }}</text>
            </view>
          </view>
        </view>
        
        <!-- 左中右三个点击区域 -->
        <view class="click-area left-area" @touchstart="touchHandlers.onTouchStart" @touchmove="touchHandlers.onTouchMove" @touchend="touchHandlers.onLeftTouchEnd"></view>
        <view class="click-area center-area" @touchstart="touchHandlers.onTouchStart" @touchmove="touchHandlers.onTouchMove" @touchend="touchHandlers.onCenterTouchEnd"></view>
        <view class="click-area right-area" @touchstart="touchHandlers.onTouchStart" @touchmove="touchHandlers.onTouchMove" @touchend="touchHandlers.onRightTouchEnd"></view>

        <!-- 分步引导：首次进入阅读页提示一次，不阻断操作 -->
        <view v-if="onboardingStep > 0" class="gesture-guide">
          <view class="gesture-guide-mask"></view>

          <!-- Step 1：翻页 -->
          <view v-if="onboardingStep === 1" class="gesture-guide-edge gesture-guide-left">
            <text class="gesture-guide-arrow gesture-guide-arrow-left">←</text>
            <text class="gesture-guide-edge-text">上一页</text>
          </view>
          <view v-if="onboardingStep === 1" class="gesture-guide-edge gesture-guide-right">
            <text class="gesture-guide-arrow gesture-guide-arrow-right">→</text>
            <text class="gesture-guide-edge-text">下一页</text>
          </view>

          <!-- Step 2：呼出菜单 -->
          <view v-if="onboardingStep === 2" class="gesture-guide-center">
            <view class="gesture-guide-center-ring"></view>
            <text class="gesture-guide-center-text">点中间呼出菜单</text>
          </view>

          <!-- Step 3：打开目录 -->
          <view v-if="onboardingStep === 3" class="gesture-guide-menu">
            <text class="gesture-guide-menu-arrow">↓</text>
            <text class="gesture-guide-menu-text">点“目录”</text>
          </view>

          <!-- Step 4：听书按钮 -->
          <view v-if="onboardingStep === 4" class="gesture-guide-tts">
            <text class="gesture-guide-tts-arrow">↑</text>
            <text class="gesture-guide-tts-text">点这里听书</text>
          </view>

          <!-- Step 5：夜间按钮 -->
          <view v-if="onboardingStep === 5" class="gesture-guide-night">
            <view class="gesture-guide-night-ring"></view>
            <text class="gesture-guide-night-text">点这里切换夜间模式</text>
          </view>

          <view :class="['gesture-guide-card', 'step-' + onboardingStep]" @click.stop>
            <view class="gesture-guide-title">{{ onboardingTitle }}</view>
            <view class="gesture-guide-desc">{{ onboardingDesc }}</view>
            <view class="gesture-guide-actions">
              <view class="gesture-guide-btn gesture-guide-btn-skip" @click.stop="skipOnboardingGuide">
                <text class="gesture-guide-btn-text">跳过引导</text>
              </view>
            </view>
          </view>
        </view>
      </view>
      
      <!-- 底部弹出菜单 -->
      <view class="bottom-menu" v-if="showMenu" @click.stop>
        <view class="menu-overlay" @click="closeMenu"></view>
        <!-- 顶部返回 + 书名栏 + 阅读时长（随菜单一起出现） -->
        <view class="top-menu-bar" :style="{ paddingTop: statusBarHeight + 'px' }">
          <view class="top-menu-title-row">
            <view class="top-menu-back" @click.stop="goBack">
              <text class="top-menu-back-arrow">←</text>
            </view>
            <view class="top-menu-title">
              <text class="top-menu-title-text">{{ bookTitle }}</text>
            </view>
          </view>
          <view class="top-menu-left">
            <view class="reading-time-row">
              <view class="reading-time-block">
                <text class="reading-time-label">本次</text>
                <text class="reading-time-value">{{ readingSessionFormatted }}</text>
                <text class="reading-time-label">今日</text>
                <text class="reading-time-value">{{ readingTodayFormatted }}</text>
              </view>
              <view class="reading-month-btn" @click.stop="openMonthStats">
                <text class="reading-month-btn-text">月</text>
              </view>
            </view>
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
            <view class="menu-item" @click="openPagePicker">
              <text class="menu-item-label">选页</text>
            </view>
          </view>
        </view>
      </view>

      <!-- 每月阅读统计浮层：折线图 -->
      <view v-if="showMonthStats" class="month-stats-overlay" @click="closeMonthStats">
        <view class="month-stats-panel" @click.stop>
          <view class="month-stats-title">阅读时长</view>
          <view class="month-stats-linechart-wrap">
            <svg class="month-stats-linechart-svg" :viewBox="monthChartLineViewBox" preserveAspectRatio="none">
              <polyline
                class="month-stats-linechart-line"
                fill="none"
                stroke-width="2"
                :points="monthChartLinePoints"
              />
            </svg>
          </view>
          <view class="month-stats-summary">本月共 {{ monthChartTotalFormatted }}</view>
          <view class="month-stats-list">
            <view v-for="item in monthStatsList" :key="item.key" class="month-stats-item">
              <text class="month-stats-item-label">{{ item.label }}</text>
              <text class="month-stats-item-value">{{ item.formatted }}</text>
            </view>
          </view>
          <view class="month-stats-close" @click="closeMonthStats">关闭</view>
        </view>
      </view>

      <!-- 固定听书小圆按钮：点击屏幕中间（底部菜单出现时）才显示，半透明，不可拖动 -->
      <view
        v-if="isTTSButtonVisible() && showMenu"
        class="tts-fab"
        @click.stop="startListenBook"
      >
        <text class="tts-fab-text">听</text>
      </view>

      <!-- 全局听书条：可悬挂到左侧/右侧/底部，整 app 生效 -->
      <global-tts-bar />

      <!-- 选页浮层：固定、禁止上下滑动；层叠卡片左右滑动，双击进入；单击空白处关闭 -->
      <view
        v-if="showPagePicker"
        class="page-picker-overlay"
        @click="closePagePicker"
        @touchmove.stop.prevent
      >
        <view class="page-picker-content" @touchmove.stop>
          <view class="page-picker-title">选择页码（双击进入）</view>
          <view class="page-picker-scroll-wrap">
          <scroll-view
            scroll-x
            class="page-picker-scroll"
            :scroll-into-view="pagePickerScrollIntoView"
            scroll-with-animation
            @scroll="onPagePickerScroll"
          >
            <view
              v-for="(pageText, i) in pagePickerPages"
              :id="'page-card-' + i"
              :key="i"
              class="page-picker-card"
              :class="{ center: i === pagePickerFloatIndex }"
              @click.stop="onPageCardTap(i)"
            >
              <text class="page-picker-card-num">{{ i + 1 }} / {{ pagePickerPages.length }}</text>
              <text class="page-picker-card-preview">{{ pagePreview(pageText) }}</text>
            </view>
            <view class="page-picker-scroll-tail"></view>
          </scroll-view>
          </view>
        </view>
      </view>
    </view>
  </template>
  
  <script setup>
  import { ref, computed, nextTick, onMounted } from 'vue'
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
import {
  isTTSButtonVisible,
  startTTS,
  pauseTTS,
  resumeTTS,
  stopTTS,
  setTTSSpeed,
  getTTSState,
  getSpeedOptions
} from '@/utils/reader/ttsService.js'
import { pagesToPageSegments, pagesToChunkSegments } from '@/utils/reader/sentenceSplit.js'
import { setTTSGlobalState, ttsCallbacks } from '@/utils/reader/ttsGlobal.js'
import GlobalTtsBar from '@/components/global-tts-bar/global-tts-bar.vue'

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

  // 阅读时长：本次连续阅读、当日累计（仅阅读页在前台时计时）
  const READING_TIME_KEY_PREFIX = 'reader_readTime_'
  const readingSessionStart = ref(null)
  const readingSessionSeconds = ref(0)
  const readingTodaySeconds = ref(0)
  const readingSessionPausedSeconds = ref(0)
  const readingSessionBaseSeconds = ref(0)
  let readingTimer = null

  const getTodayKey = () => {
    const d = new Date()
    return READING_TIME_KEY_PREFIX + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
  }

  const formatReadingTime = (totalSeconds) => {
    const s = Math.max(0, Math.floor(totalSeconds))
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const sec = s % 60
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    return `${m}:${String(sec).padStart(2, '0')}`
  }

  const readingSessionFormatted = computed(() => formatReadingTime(readingSessionSeconds.value))
  const readingTodayFormatted = computed(() => formatReadingTime(readingTodaySeconds.value))

  const startReadingTimer = () => {
    const base = readingSessionPausedSeconds.value
    readingSessionPausedSeconds.value = 0
    readingSessionBaseSeconds.value = base
    readingSessionStart.value = Date.now()
    readingSessionSeconds.value = base
    try {
      const key = getTodayKey()
      const saved = uni.getStorageSync(key)
      readingTodaySeconds.value = parseInt(saved, 10) || 0
    } catch (e) {}
    if (readingTimer) clearInterval(readingTimer)
    readingTimer = setInterval(() => {
      if (readingSessionStart.value == null) return
      readingSessionSeconds.value = readingSessionBaseSeconds.value + Math.floor((Date.now() - readingSessionStart.value) / 1000)
    }, 1000)
  }

  const stopReadingTimer = (pause = false) => {
    if (readingTimer) {
      clearInterval(readingTimer)
      readingTimer = null
    }
    if (readingSessionStart.value != null) {
      const elapsed = readingSessionSeconds.value
      readingTodaySeconds.value += elapsed
      try {
        uni.setStorageSync(getTodayKey(), String(readingTodaySeconds.value))
      } catch (e) {}
      if (pause) {
        readingSessionPausedSeconds.value = elapsed
      } else {
        readingSessionPausedSeconds.value = 0
      }
      readingSessionBaseSeconds.value = 0
      readingSessionStart.value = null
      readingSessionSeconds.value = 0
    } else if (!pause) {
      readingSessionPausedSeconds.value = 0
    }
  }

  // 每月阅读统计弹层（折线图）
  const showMonthStats = ref(false)
  const monthChartDays = ref([])
  const monthStatsList = ref([])
  const monthChartTotalFormatted = computed(() => {
    const total = monthChartDays.value.reduce((s, d) => s + (d.seconds || 0), 0)
    return formatReadingTime(total)
  })

  const monthChartLinePoints = computed(() => {
    const days = monthChartDays.value
    if (!days.length) return ''
    const maxSec = Math.max(1, ...days.map(d => d.seconds || 0))
    const w = 280
    const h = 100
    const n = days.length
    const points = days.map((d, i) => {
      const x = (n <= 1 ? 0 : i / (n - 1)) * w
      const y = h - ((d.seconds || 0) / maxSec) * h
      return `${x},${y}`
    })
    if (n === 1) points.push(`${w},${points[0].split(',')[1]}`)
    return points.join(' ')
  })

  const monthChartLineViewBox = computed(() => {
    const days = monthChartDays.value
    const w = 280
    const h = 100
    return `0 0 ${w} ${h}`
  })

  const openMonthStats = () => {
    const prefix = READING_TIME_KEY_PREFIX
    const byMonth = {}
    const byDateStr = {}
    const now = new Date()

    try {
      const info = uni.getStorageInfoSync()
      const keys = (info.keys || []).filter(k => k.startsWith(prefix))
      for (const k of keys) {
        const dateStr = k.slice(prefix.length)
        const val = parseInt(uni.getStorageSync(k), 10) || 0
        byDateStr[dateStr] = val
        const parts = dateStr.split('-')
        if (parts.length !== 3) continue
        const monthKey = parts[0] + '-' + parts[1]
        byMonth[monthKey] = (byMonth[monthKey] || 0) + val
      }
    } catch (e) {}

    const year = now.getFullYear()
    const month = now.getMonth()
    const lastDay = new Date(year, month + 1, 0).getDate()
    const currentMonthKey = year + '-' + String(month + 1).padStart(2, '0')
    const monthDays = []
    for (let d = 1; d <= lastDay; d++) {
      const dateStr = currentMonthKey + '-' + String(d).padStart(2, '0')
      monthDays.push({ day: d, seconds: byDateStr[dateStr] || 0 })
    }
    monthChartDays.value = monthDays

    const list = Object.entries(byMonth)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 12)
      .map(([key, total]) => {
        const [y, m] = key.split('-')
        return { key, label: y + '年' + parseInt(m, 10) + '月', formatted: formatReadingTime(total) }
      })
    monthStatsList.value = list
    showMonthStats.value = true
  }

  const closeMonthStats = () => {
    showMonthStats.value = false
  }

  // 分页相关
  const currentPageIndex = ref(0) // 当前页索引（在当前章节内）
  const totalPages = ref(0) // 当前章节总页数
  const currentPageContent = ref('') // 当前页显示的内容
  const pageHeight = ref(0) // 每页的高度（扣掉顶部预留区和底部安全区）
  const statusBarHeight = ref(0) // 顶部预留给状态栏的高度
  const showMenu = ref(false) // 是否显示底部菜单
  const isPageTransitioning = ref(false) // 是否正在翻页动画中
  const showPagePicker = ref(false) // 选页浮层

  // 分步引导（仅提示一次）：翻页 -> 打开菜单 -> 进入目录 -> 听书 -> 夜间模式
  // v2：升级后所有用户重新看到一遍引导
  const GUIDE_KEY_ONBOARDING = 'reader_guide_onboarding_v2'
  const onboardingCompleted = ref(false)
  const onboardingDidTurnPage = ref(false)
  const onboardingDidOpenMenu = ref(false)
  const onboardingDidOpenChapters = ref(false)
  const onboardingDidUseTTS = ref(false)
  const onboardingDidToggleNight = ref(false)

  const onboardingStep = computed(() => {
    if (onboardingCompleted.value) return 0
    if (!onboardingDidTurnPage.value) return 1
    if (!onboardingDidOpenMenu.value) return 2
    if (!onboardingDidOpenChapters.value) return 3
    if (isTTSButtonVisible() && !onboardingDidUseTTS.value) return 4
    if (!onboardingDidToggleNight.value) return 5
    return 0
  })

  const onboardingTitle = computed(() => {
    if (onboardingStep.value === 1) return '翻页引导'
    if (onboardingStep.value === 2) return '菜单引导'
    if (onboardingStep.value === 3) return '目录引导'
    if (onboardingStep.value === 4) return '听书引导'
    if (onboardingStep.value === 5) return '夜间模式引导'
    return ''
  })
  const onboardingDesc = computed(() => {
    if (onboardingStep.value === 1) return '左右点击或左右滑动翻页'
    if (onboardingStep.value === 2) return '点击屏幕中间呼出菜单'
    if (onboardingStep.value === 3) return '在菜单里点击“目录”进入章节列表'
    if (onboardingStep.value === 4) return '在菜单中点击右下角“听”开始朗读本章'
    if (onboardingStep.value === 5) return '点击右上角“夜间/日间”切换阅读模式，保护视力'
    return ''
  })

  const completeOnboardingGuide = () => {
    onboardingCompleted.value = true
    try { uni.setStorageSync(GUIDE_KEY_ONBOARDING, '1') } catch (e) {}
  }
  const skipOnboardingGuide = () => {
    completeOnboardingGuide()
  }
  const maybeStartOnboardingGuide = () => {
    try {
      const v = uni.getStorageSync(GUIDE_KEY_ONBOARDING)
      if (v === '1') {
        onboardingCompleted.value = true
        return
      }
    } catch (e) {}
    // 稍等页面渲染完成再出现
    setTimeout(() => {
      onboardingCompleted.value = false
    }, 350)
  }
  const ttsState = ref({ isPlaying: false, isPaused: false, speed: 1.0 })
  const ttsChapterFinished = ref(false) // 本章播完，显示下一章按钮
  const ttsChapterSegments = ref([]) // 当前听书的句子段 {text, pageIndex}[]
  const ttsReadingSegmentIndex = ref(-1) // 当前正在读的 segment 索引
  const pagePickerScrollIntoView = ref('') // 选页横向滚动定位到当前页
  const pagePickerCenterIndex = ref(0) // 滑动时视口最中间的卡片索引
  const pagePickerPinnedIndex = ref(null) // 单击锁定的浮上页；滑动后置空，由滑动逻辑接管
  let lastTappedPageIndex = -1
  let lastTappedPageTime = 0
  
  // 章节缓存（滑动窗口，最多3章）
  const chapterCache = ref({}) // { chapterNum: { content, pages, pageIndex } }
  const cacheWindow = ref({ prev: null, current: null, next: null }) // 缓存窗口

  // 选页浮层：当前章节的页列表
  const pagePickerPages = computed(() => {
    const ch = cacheWindow.value.current
    const cached = chapterCache.value[ch]
    return cached?.pages || []
  })

  // 当前“浮上”的卡片：优先滑动结果，否则为单击锁定的页
  const pagePickerFloatIndex = computed(() => {
    const pinned = pagePickerPinnedIndex.value
    if (pinned !== null && pinned !== undefined) return pinned
    return pagePickerCenterIndex.value
  })
  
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

    // 分步引导（不阻断操作）
    maybeStartOnboardingGuide()
    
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
    // 记忆：仅记忆上次退出该章节时的页位置
    let fixedPageIndex = loadPageIndexImpl(bookId.value, chapterNum)
    if (!Number.isFinite(fixedPageIndex) || fixedPageIndex < 0) fixedPageIndex = 0
    if (pages.length > 0 && fixedPageIndex > pages.length - 1) fixedPageIndex = pages.length - 1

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
        // 记忆：读取该章节上次退出时的页位置；若是当前章且用户已翻页，则以当前页为准
        let saved = loadPageIndexImpl(bookId.value, chapterNum)
        if (!Number.isFinite(saved) || saved < 0) saved = 0
        const basePageIndex = isCurrentChapter
          ? (Number.isFinite(currentPageIndex.value) && currentPageIndex.value > 0 ? currentPageIndex.value : saved)
          : saved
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
    if (!onboardingCompleted.value) onboardingDidOpenMenu.value = true
  }

  const closeMenu = () => {
    showMenu.value = false
    enterFullscreenReading()
  }

  // 选页：打开浮层时定位到当前页并让当前页浮上；横向滑动选页，双击进入
  const openPagePicker = () => {
    showMenu.value = false
    const pages = pagePickerPages.value
    if (!pages.length) {
      uni.showToast({ title: '本章暂无内容', icon: 'none' })
      return
    }
    const idx = currentPageIndex.value
    showPagePicker.value = true
    pagePickerPinnedIndex.value = idx
    pagePickerCenterIndex.value = idx
    pagePickerScrollIntoView.value = ''
    nextTick(() => {
      pagePickerScrollIntoView.value = 'page-card-' + idx
      setTimeout(() => {
        pagePickerScrollIntoView.value = 'page-card-' + idx
      }, 80)
    })
  }

  // 选页滑动时：视口最中间的卡片放大且置顶
  const PAGE_CARD_WIDTH = 144
  const PAGE_CARD_OVERLAP = 32
  const PAGE_CARD_STEP = PAGE_CARD_WIDTH - PAGE_CARD_OVERLAP

  const getPagePickerScrollWidth = () => {
    if (!systemInfo) return 300
    const contentW = Math.min(systemInfo.windowWidth * 0.9, 360)
    return contentW - 32
  }

  const onPagePickerScroll = (e) => {
    pagePickerPinnedIndex.value = null // 滑动优先：取消单击锁定，改由滑动决定浮上页
    const scrollLeft = e.detail?.scrollLeft ?? 0
    const viewW = getPagePickerScrollWidth()
    const centerPos = scrollLeft + viewW / 2
    const cardCenterOffset = PAGE_CARD_WIDTH / 2
    let idx = Math.round((centerPos - cardCenterOffset) / PAGE_CARD_STEP)
    const len = pagePickerPages.value.length
    idx = Math.max(0, Math.min(idx, len - 1))
    pagePickerCenterIndex.value = idx
  }

  const closePagePicker = () => {
    showPagePicker.value = false
    enterFullscreenReading()
  }

  // 全局听书条回调：阅读页挂载时注册，离开时注销
  onMounted(() => {
    ttsCallbacks.onClose = () => {
      ttsChapterFinished.value = false
      ttsChapterSegments.value = []
      ttsReadingSegmentIndex.value = -1
    }
    ttsCallbacks.onNextChapter = startNextChapterTTS
  })
 
  // 听书：从当前页第一个字读到本章末，按章朗读；支持已读/未读区分、自动翻页（仅精确模式）
  const startListenBook = () => {
    try {
      const pages = pagePickerPages.value
      if (!pages || pages.length === 0) {
        uni.showToast({ title: '本章暂无内容', icon: 'none' })
        return
      }
      const from = currentPageIndex.value
      const slicePages = pages.slice(from)
      if (slicePages.length === 0) {
        uni.showToast({ title: '本章暂无内容', icon: 'none' })
        return
      }
      const titleText = from === 0 ? (currentChapterTitle.value || '').trim() : ''
      let segments = pagesToPageSegments(slicePages, from)
      if (segments.length && titleText) {
        segments = [{ text: titleText + '。', pageIndex: from }, ...segments]
      }
      if (segments.length === 0) {
        uni.showToast({ title: '本章暂无内容', icon: 'none' })
        return
      }
      if (!onboardingCompleted.value) {
        onboardingDidUseTTS.value = true
      }
      showMenu.value = false
      enterFullscreenReading()
      ttsChapterFinished.value = false
      ttsChapterSegments.value = segments
      ttsReadingSegmentIndex.value = -1
      setTTSGlobalState({ chapterTitle: currentChapterTitle.value, isPlaying: true, chapterFinished: false })
      startTTS(segments, {
        onStateChange: (s) => {
          ttsState.value = { ...s }
          setTTSGlobalState(s)
          setTTSGlobalState({ chapterTitle: currentChapterTitle.value })
        },
        onError: (e) => {
          ttsChapterFinished.value = false
          setTTSGlobalState({ isPlaying: false, isPaused: false })
          uni.showToast({ title: '朗读失败：已停止', icon: 'none', duration: 1800 })
          console.warn('tts error', e)
        },
        onAllDone: async () => {
          // 当前章节播完：若有下一章则自动继续朗读，否则标记结束
          if (cacheWindow.value.next) {
            await startNextChapterTTS(true)
          } else {
            ttsChapterFinished.value = true
            setTTSGlobalState({ chapterFinished: true })
          }
        },
        onPageChange: (pageIndex) => {
          if (pageIndex !== currentPageIndex.value) {
            goToPageByIndex(pageIndex)
          }
        },
        onSegmentChange: (idx) => {
          ttsReadingSegmentIndex.value = idx
        }
      })
    } catch (e) {
      console.warn('startListenBook', e)
      uni.showToast({ title: '听书不可用，请使用自定义基座或云打包', icon: 'none' })
    }
  }

  // 翻页后若正在听书，则从新当前页重新开始朗读
  const restartTTSIfPlaying = () => {
    if (ttsState.value.isPlaying && !ttsChapterFinished.value) {
      stopTTS()
      nextTick(() => {
        startListenBook()
      })
    }
  }

  const ttsSpeedOptions = getSpeedOptions()
  const ttsSpeedLabel = computed(() => {
    const s = ttsState.value.speed
    const opt = ttsSpeedOptions.find(o => Math.abs(o.value - s) < 0.01)
    return opt ? opt.label : s.toFixed(1) + 'x'
  })

  const toggleTTSPlayPause = () => {
    if (ttsState.value.isPaused) resumeTTS()
    else pauseTTS()
  }

  const cycleTTSSpeed = () => {
    console.log('cycleTTSSpeed clicked, current speed:', ttsState.value.speed)
    const opts = ttsSpeedOptions
    const idx = opts.findIndex(o => Math.abs(o.value - ttsState.value.speed) < 0.01)
    const nextIdx = idx >= 0 && idx < opts.length - 1 ? idx + 1 : 0
    const newSpeed = opts[nextIdx].value
    console.log('new speed:', newSpeed)
    setTTSSpeed(newSpeed)
    ttsState.value = { ...ttsState.value, speed: newSpeed }
    uni.showToast({ title: '语速 ' + opts[nextIdx].label, icon: 'none', duration: 800 })
  }

  const closeTTSPlayer = () => {
    stopTTS()
    ttsChapterFinished.value = false
    ttsChapterSegments.value = []
    ttsReadingSegmentIndex.value = -1
    setTTSGlobalState({ isPlaying: false, chapterFinished: false })
  }

  // 下一章：跳转到下一章并从第一页开始朗读
  // fromAuto=true 表示由上一章播完自动触发，此时尽量避免重复 toast
  let isTTSChapterSwitching = false
  const startNextChapterTTS = async (fromAuto = false) => {
    if (isTTSChapterSwitching) return
    if (!cacheWindow.value.next) {
      if (!fromAuto) {
        uni.showToast({ title: '已是最后一章', icon: 'none' })
      }
      return
    }
    isTTSChapterSwitching = true
    ttsChapterFinished.value = false
    stopTTS()
    // 关键：切章前先置 0，否则 loadChapter 异步完成时会用上一章的 currentPageIndex 覆盖新章
    // 导致“记忆阅读位置”逻辑污染新章，出现只读章节名、或从中间某页开始读的 bug
    currentPageIndex.value = 0
    try {
      await slideWindowToNext(true)
      const ch = cacheWindow.value.current
      const cached = chapterCache.value[ch]
      if (!cached || !cached.pages || cached.pages.length === 0) {
        if (!fromAuto) {
          uni.showToast({ title: '下一章加载中，请稍候', icon: 'none' })
        }
        return
      }
      // 强制新章从第一页开始，覆盖 loadChapter 可能写入的旧 pageIndex
      currentChapterTitle.value = cached.title
      currentPageIndex.value = 0
      totalPages.value = cached.pages.length
      currentPageContent.value = cached.pages[0] || ''
      if (chapterCache.value[ch]) chapterCache.value[ch].pageIndex = 0

      const titleText = (currentChapterTitle.value || '').trim()
      let segments = pagesToPageSegments(cached.pages, 0)
      if (segments.length === 0) {
        uni.showToast({ title: '下一章暂无内容', icon: 'none' })
        return
      }
      if (titleText) {
        segments = [{ text: titleText + '。', pageIndex: 0 }, ...segments]
      }
      ttsChapterSegments.value = segments
      ttsReadingSegmentIndex.value = -1
      setTTSGlobalState({ chapterTitle: currentChapterTitle.value, isPlaying: true, chapterFinished: false })
      startTTS(segments, {
        onStateChange: (s) => {
          ttsState.value = { ...s }
          setTTSGlobalState(s)
          setTTSGlobalState({ chapterTitle: currentChapterTitle.value })
        },
        onError: (e) => {
          ttsChapterFinished.value = false
          setTTSGlobalState({ isPlaying: false, isPaused: false })
          uni.showToast({ title: '朗读失败：已停止', icon: 'none', duration: 1800 })
          console.warn('tts error', e)
        },
        onAllDone: async () => {
          if (cacheWindow.value.next) {
            await startNextChapterTTS(true)
          } else {
            ttsChapterFinished.value = true
            setTTSGlobalState({ chapterFinished: true })
          }
        },
        onPageChange: (pageIndex) => {
          if (pageIndex !== currentPageIndex.value) {
            goToPageByIndex(pageIndex)
          }
        },
        onSegmentChange: (idx) => {
          ttsReadingSegmentIndex.value = idx
        }
      })
    } finally {
      isTTSChapterSwitching = false
    }
  }

  const pagePreview = (text) => {
    if (!text || typeof text !== 'string') return ''
    const t = text.replace(/\s+/g, ' ').trim()
    return t.length > 28 ? t.slice(0, 28) + '…' : t
  }

  const onPageCardTap = (index) => {
    const now = Date.now()
    if (lastTappedPageIndex === index && now - lastTappedPageTime < 400) {
      lastTappedPageIndex = -1
      goToPageByIndex(index)
      restartTTSIfPlaying()
      closePagePicker()
      return
    }
    lastTappedPageIndex = index
    lastTappedPageTime = now
    // 单击：让该页浮上（放大置顶）；若之后再滑动则改由滑动决定
    pagePickerPinnedIndex.value = index
  }

  const goToPageByIndex = (index) => {
    const ch = cacheWindow.value.current
    const cached = chapterCache.value[ch]
    if (!cached || !cached.pages || !cached.pages[index]) return
    cached.pageIndex = index
    displayCurrentChapter()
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
    if (!onboardingCompleted.value) onboardingDidToggleNight.value = true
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
      const msg = (err && err.errMsg) ? String(err.errMsg) : ''
      const isNetwork = /fail|resolve|network|timeout/i.test(msg)
      uni.showToast({
        title: isNetwork ? '网络异常，请检查网络后重试' : '获取章节列表失败',
        icon: 'none',
        duration: 2500
      })
    })
  }

  // 保存当前页索引
  let pageIndexDirty = false
  const savePageIndex = () => {
    const chapterNum = cacheWindow.value.current
    if (!chapterNum) return
    if (chapterCache.value[chapterNum]) {
      chapterCache.value[chapterNum].pageIndex = currentPageIndex.value
    }
    pageIndexDirty = true
  }

  // 仅在离开章节/关闭阅读页时持久化页位置（记忆“上次关闭章节时的页”）
  const persistPageIndex = () => {
    if (!pageIndexDirty) return
    const chapterNum = cacheWindow.value.current
    if (!chapterNum) return
    savePageIndexImpl(bookId.value, chapterNum, currentPageIndex.value)
    pageIndexDirty = false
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

    // 引导：用户尝试翻页
    if (!onboardingCompleted.value) onboardingDidTurnPage.value = true
    
    // 开始翻页动画
    isPageTransitioning.value = true
    
    if (currentPageIndex.value > 0) {
      // 同一章节内的上一页
      setTimeout(() => {
        currentPageIndex.value--
        currentPageContent.value = cached.pages[currentPageIndex.value]
        savePageIndex()
        saveReadingProgress()
        restartTTSIfPlaying()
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
              restartTTSIfPlaying()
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

    // 引导：用户尝试翻页
    if (!onboardingCompleted.value) onboardingDidTurnPage.value = true
    
    // 开始翻页动画
    isPageTransitioning.value = true
    
    if (currentPageIndex.value < cached.pages.length - 1) {
      // 同一章节内的下一页
      setTimeout(() => {
        currentPageIndex.value++
        currentPageContent.value = cached.pages[currentPageIndex.value]
        savePageIndex()
        saveReadingProgress()
        restartTTSIfPlaying()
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
              restartTTSIfPlaying()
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
    if (!onboardingCompleted.value) {
      onboardingDidOpenChapters.value = true
      completeOnboardingGuide()
    }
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
  
  // 页面显示时：进入全屏阅读、隐藏底部 tabBar + 保存进度 + 阅读计时
  onShow(() => {
    enterFullscreenReading()

    // 启动时钟
    updateClock()
    if (clockTimer) {
      clearInterval(clockTimer)
    }
    clockTimer = setInterval(updateClock, 1000)

    // 阅读时长：进入阅读页即开始计时
    startReadingTimer()

    // 隐藏全局 tabBar（如果存在），避免占用底部空间
    try {
      uni.hideTabBar({ animation: false })
    } catch (e) {
      console.error('隐藏 tabBar 失败', e)
    }

    if (bookId.value && cacheWindow.value.current) {
      // 不在显示时写入页记忆；仅在离开/关闭时持久化
      saveReadingProgress()
    }
  })
  
  // 页面隐藏时：退出全屏、恢复 tabBar + 保存进度 + 暂停本次计时（挂后台，下次接着计）
  onHide(() => {
    exitFullscreenReading()
    if (clockTimer) {
      clearInterval(clockTimer)
      clockTimer = null
    }
    stopReadingTimer(true)

    try {
      uni.showTabBar({ animation: false })
    } catch (e) {
      console.error('显示 tabBar 失败', e)
    }

    if (bookId.value && cacheWindow.value.current) {
      persistPageIndex()
      saveReadingProgress()
    }
  })
  
  // 页面卸载时：清理资源并重置本次计时（退出后台，下次重新开始）
  onUnload(() => {
    exitFullscreenReading()
    ttsCallbacks.onClose = null
    ttsCallbacks.onNextChapter = null
    ttsCallbacks.onModeChange = null
    if (clockTimer) {
      clearInterval(clockTimer)
      clockTimer = null
    }
    stopReadingTimer(false)
    readingSessionPausedSeconds.value = 0

    try {
      uni.showTabBar({ animation: false })
    } catch (e) {
      console.error('显示 tabBar 失败', e)
    }

    if (bookId.value && cacheWindow.value.current) {
      persistPageIndex()
      saveReadingProgress()
    }
    chapterCache.value = {}
    cacheWindow.value = { prev: null, current: null, next: null }
  })
  </script>
  
  <style scoped src="./read.css"></style>
