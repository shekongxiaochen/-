/**
 * @file fullscreen.js
 * @description 阅读页全屏控制：APP-PLUS 下隐藏/显示系统状态栏、底部虚拟按键，实现沉浸式阅读。
 */

export function enterFullscreenReading() {
  // #ifdef APP-PLUS
  try {
    if (typeof plus !== 'undefined' && plus.navigator && plus.navigator.setFullscreen) {
      plus.navigator.setFullscreen(true)
    }
  } catch (e) {
    console.error('进入全屏失败', e)
  }
  // #endif
}

export function exitFullscreenReading() {
  // #ifdef APP-PLUS
  try {
    if (typeof plus !== 'undefined' && plus.navigator && plus.navigator.setFullscreen) {
      plus.navigator.setFullscreen(false)
    }
  } catch (e) {
    console.error('退出全屏失败', e)
  }
  // #endif
}
