'use client'

import { useEffect, useState } from 'react'

/**
 * 서버가 알려 준 남은 시간(ms)을 받아 화면에서 초 단위로 줄여 간다.
 * stamp가 바뀌면(새 소식이 오면) 다시 맞춘다.
 */
export function useRemain(remainMs: number, stamp: unknown) {
  const [left, setLeft] = useState(() => Math.ceil(remainMs / 1000))

  useEffect(() => {
    const endsAt = performance.now() + remainMs
    const update = () => setLeft(Math.max(0, Math.ceil((endsAt - performance.now()) / 1000)))
    update()
    if (remainMs <= 0) return
    const timer = setInterval(update, 200)
    return () => clearInterval(timer)
  }, [remainMs, stamp])

  return left
}
