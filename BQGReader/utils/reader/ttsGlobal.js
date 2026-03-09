/**
 * 听书全局状态：整 app 内听书条显示、悬挂位置（可贴左侧/右侧/底部），位置持久化
 */
import { ref } from 'vue'

const STORAGE_KEY = 'bqg_tts_bar_position'

export const ttsGlobalState = ref({
  isPlaying: false,
  isPaused: false,
  speed: 1.0,
  chapterTitle: '',
  chapterFinished: false
})

/** 'left' | 'right' | 'bottom' */
export const ttsBarDock = ref('bottom')
/** 底部时：距底 px；左侧/右侧时：距顶 px */
export const ttsBarOffset = ref(80)

/** 阅读页注册的回调：关闭、下一章、模式切换 */
export const ttsCallbacks = { onClose: null, onNextChapter: null }

export function setTTSGlobalState (payload) {
  const s = ttsGlobalState.value
  if (payload.isPlaying !== undefined) s.isPlaying = payload.isPlaying
  if (payload.isPaused !== undefined) s.isPaused = payload.isPaused
  if (payload.speed !== undefined) s.speed = payload.speed
  if (payload.chapterTitle !== undefined) s.chapterTitle = payload.chapterTitle
  if (payload.chapterFinished !== undefined) s.chapterFinished = payload.chapterFinished
}

export function setTTSBarPosition (dock, offset) {
  ttsBarDock.value = dock
  ttsBarOffset.value = offset
  saveBarPosition()
}

function saveBarPosition () {
  try {
    uni.setStorageSync(STORAGE_KEY, {
      dock: ttsBarDock.value,
      offset: ttsBarOffset.value
    })
  } catch (e) {
    console.warn('ttsGlobal saveBarPosition', e)
  }
}

export function loadBarPosition () {
  try {
    const raw = uni.getStorageSync(STORAGE_KEY)
    if (raw && (raw.dock === 'left' || raw.dock === 'right' || raw.dock === 'bottom')) {
      ttsBarDock.value = raw.dock
      if (typeof raw.offset === 'number' && raw.offset >= 0) {
        ttsBarOffset.value = raw.offset
      }
    }
  } catch (e) {
    console.warn('ttsGlobal loadBarPosition', e)
  }
}
