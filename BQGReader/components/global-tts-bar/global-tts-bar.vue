<template>
  <view
    v-if="visible"
    :class="['global-tts-bar', 'dock-' + ttsBarDock, { 'night-mode': isNightMode }]"
    :style="barStyle"
    @touchstart="onTouchStart"
    @touchmove.prevent="onTouchMove"
    @touchend="onTouchEnd"
  >
    <view class="global-tts-inner">
      <view class="global-tts-info">
        <text class="global-tts-chapter">{{ ttsGlobalState.chapterTitle || '听书' }}</text>
        <text class="global-tts-hint">{{ ttsGlobalState.chapterFinished ? '播报完毕' : (ttsGlobalState.isPaused ? '已暂停' : '朗读中') }}</text>
      </view>
      <view class="global-tts-controls">
        <view v-if="!ttsGlobalState.chapterFinished" class="global-tts-btn" @click.stop="togglePlayPause">
          <text>{{ ttsGlobalState.isPaused ? '▶' : '⏸' }}</text>
        </view>
        <view v-if="!ttsGlobalState.chapterFinished" class="global-tts-speed" @click.stop="cycleSpeed">
          <text class="global-tts-speed-label">{{ ttsSpeedLabel }}</text>
        </view>
        <view class="global-tts-btn global-tts-btn-close" @click.stop="onClose">
          <text>✕</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import { computed, ref, onMounted } from 'vue'
import { useStore } from 'vuex'
import {
  ttsGlobalState,
  ttsBarDock,
  ttsBarOffset,
  ttsCallbacks,
  setTTSBarPosition,
  loadBarPosition
} from '@/utils/reader/ttsGlobal.js'
import { pauseTTS, resumeTTS, stopTTS, setTTSSpeed, getSpeedOptions } from '@/utils/reader/ttsService.js'

export default {
  name: 'GlobalTtsBar',
  setup () {
    const store = useStore()
    const isNightMode = computed(() => store.state.theme === 'dark')
    const sys = uni.getSystemInfoSync()
    const W = sys.windowWidth || 375
    const H = sys.windowHeight || 667

    const visible = computed(() =>
      ttsGlobalState.value.isPlaying || ttsGlobalState.value.chapterFinished
    )

    const barStyle = computed(() => {
      const dock = ttsBarDock.value
      const offset = ttsBarOffset.value
      if (dock === 'left') {
        return { left: '0', top: offset + 'px', right: 'auto', bottom: 'auto', width: 'auto' }
      }
      if (dock === 'right') {
        return { right: '0', left: 'auto', top: offset + 'px', bottom: 'auto', width: 'auto' }
      }
      return { left: '12px', right: '12px', bottom: offset + 'px', top: 'auto', width: 'auto' }
    })

    const ttsSpeedOptions = getSpeedOptions()
    const ttsSpeedLabel = computed(() => {
      const s = ttsGlobalState.value.speed
      const opt = ttsSpeedOptions.find(o => Math.abs(o.value - s) < 0.01)
      return opt ? opt.label : s.toFixed(1) + 'x'
    })

    let dragStart = null
    let dragging = false

    function onTouchStart (e) {
      const t = e.touches && e.touches[0]
      if (!t) return
      dragStart = {
        x: t.clientX,
        y: t.clientY,
        dock: ttsBarDock.value,
        offset: ttsBarOffset.value
      }
      dragging = false
    }

    function onTouchMove (e) {
      const t = e.touches && e.touches[0]
      if (!t || !dragStart) return
      const dy = t.clientY - dragStart.y
      const dx = t.clientX - dragStart.x
      // 小范围抖动不认为是拖动，避免误触点击时条位置抖动
      if (!dragging && Math.abs(dx) < 5 && Math.abs(dy) < 5) return
      dragging = true

      if (dragStart.dock === 'bottom') {
        // 底部模式：手指上滑（dy<0）=> bottom 增大 => 条向上；下滑（dy>0）=> bottom 变小 => 条向下
        const bottom = Math.max(20, Math.min(H - 100, dragStart.offset - dy))
        ttsBarOffset.value = Math.round(bottom)
      } else {
        // 侧边模式：手指上滑（dy<0）=> top 变小 => 条向上；下滑（dy>0）=> top 变大 => 条向下
        const top = Math.max(40, Math.min(H - 120, dragStart.offset + dy))
        ttsBarOffset.value = Math.round(top)
      }
    }

    function onTouchEnd (e) {
      if (!dragStart) return
      if (!dragging) {
        dragStart = null
        return
      }
      const t = e.changedTouches && e.changedTouches[0]
      if (!t) {
        dragStart = null
        return
      }
      const edgeW = Math.min(100, W * 0.25)
      if (t.clientX <= edgeW) {
        setTTSBarPosition('left', Math.max(40, Math.min(H - 120, t.clientY - 40)))
      } else if (t.clientX >= W - edgeW) {
        setTTSBarPosition('right', Math.max(40, Math.min(H - 120, t.clientY - 40)))
      } else {
        const bottom = Math.max(20, H - t.clientY)
        setTTSBarPosition('bottom', Math.min(H - 100, bottom))
      }
      dragStart = null
      dragging = false
    }

    function togglePlayPause () {
      if (ttsGlobalState.value.isPaused) resumeTTS()
      else pauseTTS()
    }

    function cycleSpeed () {
      const opts = getSpeedOptions()
      const idx = opts.findIndex(o => Math.abs(o.value - ttsGlobalState.value.speed) < 0.01)
      const nextIdx = idx >= 0 && idx < opts.length - 1 ? idx + 1 : 0
      const newSpeed = opts[nextIdx].value
      setTTSSpeed(newSpeed)
      ttsGlobalState.value = { ...ttsGlobalState.value, speed: newSpeed }
      uni.showToast({ title: '语速 ' + opts[nextIdx].label, icon: 'none', duration: 800 })
    }

    function onClose () {
      stopTTS()
      ttsGlobalState.value = { ...ttsGlobalState.value, isPlaying: false, chapterFinished: false }
      if (ttsCallbacks.onClose) ttsCallbacks.onClose()
    }

    onMounted(() => {
      loadBarPosition()
    })

    return {
      visible,
      ttsGlobalState,
      ttsBarDock,
      ttsBarOffset,
      barStyle,
      isNightMode,
      ttsSpeedLabel,
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      togglePlayPause,
      cycleSpeed,
      onClose
    }
  }
}
</script>

<style scoped>
.global-tts-bar {
  position: fixed;
  z-index: 9999;
  padding: 12px 16px;
  border-radius: 14px;
  background-color: rgba(250, 243, 229, 0.55);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
}
.global-tts-bar.night-mode {
  background-color: rgba(38, 43, 51, 0.55);
}

/* 底部悬挂：横向 */
.global-tts-bar.dock-bottom {
  left: 12px;
  right: 12px;
  width: auto;
}
.global-tts-bar.dock-bottom .global-tts-inner {
  display: block;
}
.global-tts-bar.dock-bottom .global-tts-info {
  margin-bottom: 10px;
}
.global-tts-bar.dock-bottom .global-tts-controls {
  flex-direction: row;
  gap: 20px;
}

/* 左侧/右侧悬挂：竖向窄条 */
.global-tts-bar.dock-left,
.global-tts-bar.dock-right {
  width: 52px;
  min-height: 120px;
  padding: 10px 8px;
}
.global-tts-bar.dock-left .global-tts-inner,
.global-tts-bar.dock-right .global-tts-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.global-tts-bar.dock-left .global-tts-info,
.global-tts-bar.dock-right .global-tts-info {
  flex-direction: column;
  margin-bottom: 0;
  width: 100%;
  align-items: center;
}
.global-tts-bar.dock-left .global-tts-chapter,
.global-tts-bar.dock-right .global-tts-chapter {
  font-size: 12px;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.global-tts-bar.dock-left .global-tts-hint,
.global-tts-bar.dock-right .global-tts-hint {
  font-size: 10px;
  margin-left: 0;
}
.global-tts-bar.dock-left .global-tts-controls,
.global-tts-bar.dock-right .global-tts-controls {
  flex-direction: column;
  gap: 6px;
}
.global-tts-bar.dock-left .global-tts-btn,
.global-tts-bar.dock-right .global-tts-btn {
  width: 36px;
  height: 36px;
  border-radius: 18px;
  font-size: 14px;
}
.global-tts-bar.dock-left .global-tts-btn-next,
.global-tts-bar.dock-right .global-tts-btn-next {
  padding: 0 8px;
  width: auto;
  font-size: 12px;
}
.global-tts-bar.dock-left .global-tts-speed,
.global-tts-bar.dock-right .global-tts-speed {
  padding: 6px 10px;
  min-height: 32px;
  font-size: 12px;
}
.global-tts-bar.dock-left .global-tts-mode,
.global-tts-bar.dock-right .global-tts-mode {
  padding: 4px 8px;
  min-height: 28px;
}
.global-tts-bar.dock-left .global-tts-mode .global-tts-mode-label,
.global-tts-bar.dock-right .global-tts-mode .global-tts-mode-label {
  font-size: 11px;
}

.global-tts-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.global-tts-chapter {
  font-size: 13px;
  color: #3b2f23;
  font-weight: 600;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.global-tts-bar.night-mode .global-tts-chapter {
  /* 与夜间正文颜色保持一致：#d1d5db */
  color: #d1d5db;
}
.global-tts-hint {
  font-size: 11px;
  color: #6b7280;
  margin-left: 8px;
}
.global-tts-bar.night-mode .global-tts-hint {
  color: #9ca3af;
}
.global-tts-controls {
  display: flex;
  align-items: center;
  justify-content: center;
}
.global-tts-btn {
  width: 44px;
  height: 44px;
  border-radius: 22px;
  background-color: #7c6a4a;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
}
.global-tts-btn:active {
  opacity: 0.85;
}
.global-tts-btn-close {
  background-color: rgba(107, 114, 128, 0.6);
  font-size: 16px;
}
.global-tts-btn-next {
  padding: 0 16px;
  width: auto;
  font-size: 14px;
}
.global-tts-speed {
  padding: 10px 18px;
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 22px;
  background-color: rgba(124, 106, 74, 0.2);
}
.global-tts-speed:active {
  opacity: 0.8;
}
.global-tts-speed-label {
  font-size: 14px;
  color: #3b2f23;
  font-weight: 500;
}
.global-tts-bar.night-mode .global-tts-speed-label {
  color: #e5e7eb;
}
.global-tts-bar.night-mode .global-tts-speed {
  background-color: rgba(156, 163, 175, 0.25);
}
.global-tts-mode {
  padding: 8px 14px;
  min-height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18px;
  background-color: rgba(124, 106, 74, 0.2);
}
.global-tts-mode:active {
  opacity: 0.8;
}
.global-tts-mode-label {
  font-size: 13px;
  color: #3b2f23;
  font-weight: 500;
}
.global-tts-bar.night-mode .global-tts-mode-label {
  color: #e5e7eb;
}
.global-tts-bar.night-mode .global-tts-mode {
  background-color: rgba(156, 163, 175, 0.25);
}
</style>
