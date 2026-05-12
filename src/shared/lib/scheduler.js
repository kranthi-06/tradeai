export function requestIdleTask(callback, timeout = 1200) {
  if (typeof window === 'undefined') return 0
  if ('requestIdleCallback' in window) {
    return window.requestIdleCallback(callback, { timeout })
  }
  return window.setTimeout(() => callback({ didTimeout: true, timeRemaining: () => 0 }), 1)
}

export function cancelIdleTask(id) {
  if (typeof window === 'undefined' || !id) return
  if ('cancelIdleCallback' in window) {
    window.cancelIdleCallback(id)
    return
  }
  window.clearTimeout(id)
}

export function createFrameBatcher(flush, frameBudgetMs = 50, options = {}) {
  let queue = []
  let timer = null
  let frame = null
  const maxQueue = Math.max(1, Number(options.maxQueue) || 24)
  const onDrop = typeof options.onDrop === 'function' ? options.onDrop : null
  const onFlush = typeof options.onFlush === 'function' ? options.onFlush : null

  const clearScheduled = () => {
    if (timer) window.clearTimeout(timer)
    if (frame) window.cancelAnimationFrame(frame)
    timer = null
    frame = null
  }

  const run = () => {
    clearScheduled()
    if (queue.length === 0) return
    const batch = queue
    queue = []
    onFlush?.({ batchSize: batch.length, queueDepth: 0 })
    flush(batch)
  }

  return {
    push(item) {
      if (queue.length >= maxQueue) {
        const dropped = queue.splice(0, queue.length - maxQueue + 1)
        onDrop?.({ dropped: dropped.length, queueDepth: queue.length })
      }
      queue.push(item)
      if (timer || frame) return
      frame = window.requestAnimationFrame(run)
      timer = window.setTimeout(run, frameBudgetMs)
    },
    dispose() {
      clearScheduled()
      queue = []
    },
  }
}
