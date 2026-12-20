'use client'

import { useEffect, useRef, useState } from 'react'

/** 3, 2, 1. remainMs는 서버가 알려준 남은 시간 */
export function Countdown({ remainMs, onTick }: { remainMs: number; onTick?: () => void }) {
  const [left, setLeft] = useState(() => Math.max(1, Math.ceil(remainMs / 1000)))
  const tick = useRef(onTick)

  useEffect(() => {
    const endsAt = performance.now() + remainMs
    const timer = setInterval(
      () => setLeft(Math.max(1, Math.ceil((endsAt - performance.now()) / 1000))),
      50,
    )
    return () => clearInterval(timer)
  }, [remainMs])

  // 숫자가 바뀔 때만 소리를 낸다
  useEffect(() => {
    tick.current?.()
  }, [left])

  return (
    <span key={left} className="block animate-pop font-display leading-none tabular-nums">
      {left}
    </span>
  )
}
