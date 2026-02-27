/**
 * @file touchHandler.js
 * @description 阅读页触摸/滑动手势：区分点击与滑动，左/中/右区域分别处理上一页、打开菜单、下一页。
 * @param {{ onPrevPage: () => void, onNextPage: () => void, onOpenMenu: () => void }} callbacks
 * @returns {{ onTouchStart, onTouchMove, onLeftTouchEnd, onCenterTouchEnd, onRightTouchEnd }}
 */
export function createTouchHandlers(callbacks) {
  const { onPrevPage, onNextPage, onOpenMenu } = callbacks

  let touchStartX = 0
  let touchStartY = 0
  let touchStartTime = 0
  let isScrolling = false
  let isSwipeGesture = false

  function onTouchStart(e) {
    touchStartX = e.touches[0].clientX
    touchStartY = e.touches[0].clientY
    touchStartTime = Date.now()
    isScrolling = false
    isSwipeGesture = false
  }

  function onTouchMove(e) {
    const currentX = e.touches[0].clientX
    const currentY = e.touches[0].clientY
    const deltaX = currentX - touchStartX
    const deltaY = currentY - touchStartY
    const absDeltaX = Math.abs(deltaX)
    const absDeltaY = Math.abs(deltaY)

    if (absDeltaY > absDeltaX && absDeltaY > 10) {
      isScrolling = true
    }
    if (absDeltaX > absDeltaY && absDeltaX > 30) {
      isSwipeGesture = true
    }
  }

  function handleTouchEnd(e, area) {
    if (isScrolling) {
      isSwipeGesture = false
      return
    }

    const touchEndX = e.changedTouches[0].clientX
    const touchEndY = e.changedTouches[0].clientY
    const touchEndTime = Date.now()
    const deltaX = touchEndX - touchStartX
    const deltaY = touchEndY - touchStartY
    const absDeltaX = Math.abs(deltaX)
    const absDeltaY = Math.abs(deltaY)
    const deltaTime = touchEndTime - touchStartTime

    if (isSwipeGesture && absDeltaX > 50 && absDeltaX > absDeltaY) {
      if (deltaX < 0) onNextPage()
      else if (deltaX > 0) onPrevPage()
      isSwipeGesture = false
      return
    }

    if (absDeltaX < 20 && absDeltaY < 20 && deltaTime < 300) {
      if (area === 'left') onPrevPage()
      else if (area === 'center') onOpenMenu()
      else if (area === 'right') onNextPage()
    }
    isSwipeGesture = false
  }

  return {
    onTouchStart,
    onTouchMove,
    onLeftTouchEnd: (e) => handleTouchEnd(e, 'left'),
    onCenterTouchEnd: (e) => handleTouchEnd(e, 'center'),
    onRightTouchEnd: (e) => handleTouchEnd(e, 'right')
  }
}
