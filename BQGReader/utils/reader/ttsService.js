/**
 * @file ttsService.js
 * @description 听书服务：播放器式控制（开始/暂停/语速），按章朗读，从当前页首字开始
 */
import { speak as ttsSpeak, stop as ttsStop, setSpeechRate as ttsSetSpeechRate } from '@/uni_modules/uts-bqg-tts'

const plugin = { speak: ttsSpeak, stop: ttsStop, setSpeechRate: ttsSetSpeechRate }

let state = {
  isPlaying: false,
  isPaused: false,
  currentIndex: 0,
  segments: [],
  speed: 1.0,
  onStateChange: null,
  onAllDone: null,
  onError: null,
  onPageChange: null,
  onSegmentChange: null
}
let delayTimer = null

const SPEED_OPTIONS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5]
const SPEED_LABELS = ['0.5x', '0.75x', '1x', '1.25x', '1.5x', '2x', '2.5x']

function clearTimer() {
  if (delayTimer) {
    clearTimeout(delayTimer)
    delayTimer = null
  }
}

function notifyState() {
  state.onStateChange?.({ ...state })
}

function next() {
  if (state.isPaused) {
    clearTimer()
    return
  }
  if (state.currentIndex >= state.segments.length) {
    clearTimer()
    state.isPlaying = false
    state.isPaused = false
    notifyState()
    state.onAllDone?.()
    return
  }
  const idx = state.currentIndex
  const seg = state.segments[idx]
  const text = (seg?.text || '').trim()
  const pageIndex = seg?.pageIndex ?? 0

  if (!text) {
    state.currentIndex += 1
    next()
    return
  }

  state.onSegmentChange?.(idx)
  // 连贯模式：不翻页，只等切章节时再切换
  const pageOffsets = seg?.pageOffsets
  if (!pageOffsets || pageOffsets.length === 0) {
    state.onPageChange?.(pageIndex)
  }

  try {
    plugin.setSpeechRate(state.speed)
    plugin.speak({
      text,
      utteranceId: String(idx),
      onError: () => {
        clearTimer()
        state.isPlaying = false
        state.isPaused = false
        notifyState()
        state.onError?.(new Error('tts speak error'))
      },
      onDone: () => {
        clearTimer()
        if (state.isPaused) return
        state.currentIndex = idx + 1
        next()
      }
    })
  } catch (e) {
    console.warn('tts speak:', e)
    state.isPlaying = false
    notifyState()
    state.onError?.(e)
  }
}

export function isTTSSupported() {
  const sys = uni.getSystemInfoSync()
  return !!(sys && sys.platform === 'android')
}

export function isTTSButtonVisible() {
  return isTTSSupported()
}

/** 获取当前状态 */
export function getTTSState() {
  return { ...state }
}

/** 设置语速 0.5～2.5 */
export function setTTSSpeed(rate) {
  state.speed = Math.max(0.5, Math.min(2.5, rate))
  try {
    plugin.setSpeechRate(state.speed)
  } catch (e) {
    console.warn('setSpeechRate:', e)
  }
  notifyState()
}

/** 语速选项 */
export function getSpeedOptions() {
  return SPEED_OPTIONS.map((v, i) => ({ value: v, label: SPEED_LABELS[i] }))
}

/** 开始朗读：segments 为 {text, pageIndex}[]，或兼容旧版 texts 字符串数组 */
export function startTTS(segmentsOrTexts, options = {}) {
  const segments = Array.isArray(segmentsOrTexts) && segmentsOrTexts.length > 0
    ? (typeof segmentsOrTexts[0] === 'object' && segmentsOrTexts[0].text != null
        ? [...segmentsOrTexts]
        : segmentsOrTexts.map((t, i) => ({ text: t, pageIndex: i })))
    : []
  if (segments.length === 0) return
  plugin.stop()
  clearTimer()
  state = {
    isPlaying: true,
    isPaused: false,
    currentIndex: 0,
    segments,
    speed: state.speed,
    onStateChange: options.onStateChange || state.onStateChange,
    onAllDone: options.onAllDone || state.onAllDone,
    onError: options.onError || state.onError,
    onPageChange: options.onPageChange || state.onPageChange,
    onSegmentChange: options.onSegmentChange || state.onSegmentChange
  }
  notifyState()
  next()
}

/** 暂停：保留 currentIndex，恢复时从该段接着读（若用户未手动换页） */
export function pauseTTS() {
  if (!state.isPlaying) return
  state.isPaused = true
  plugin.stop()
  clearTimer()
  notifyState()
}

/** 继续：从暂停前的段接着朗读（currentIndex 未变） */
export function resumeTTS() {
  if (!state.isPlaying || !state.isPaused) return
  state.isPaused = false
  notifyState()
  next()
}

/** 停止 */
export function stopTTS() {
  state.isPlaying = false
  state.isPaused = false
  state.segments = []
  state.currentIndex = 0
  clearTimer()
  plugin.stop()
  notifyState()
}

/** 兼容旧接口 */
export function speakQueue(texts, onAllDone) {
  startTTS(texts, {
    onAllDone,
    onStateChange: state.onStateChange
  })
}
