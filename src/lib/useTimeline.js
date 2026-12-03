import { useEffect, useState, useSyncExternalStore } from 'react'

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

function subscribeReducedMotion(callback) {
  const query = window.matchMedia(reducedMotionQuery)
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

// Người dùng bật "giảm chuyển động" trong máy
export function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribeReducedMotion, () => window.matchMedia(reducedMotionQuery).matches)
}

// Tiến độ 0 → 1 của một hiệu ứng dài `duration` ms, bắt đầu khi running = true.
// Giảm chuyển động: nhảy thẳng tới 1.
export function useTimeline(duration, running) {
  const reduced = usePrefersReducedMotion()
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (!running || reduced) return undefined
    let frame
    const start = performance.now()
    const step = (now) => {
      const value = Math.min((now - start) / duration, 1)
      setProgress(value)
      if (value < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [duration, running, reduced])

  if (!running) return 0
  return reduced ? 1 : progress
}

export const easeOutCubic = (t) => 1 - (1 - t) ** 3
export const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2
