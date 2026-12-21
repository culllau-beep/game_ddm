'use client'

import { useEffect, useRef } from 'react'
import { drawRunner, fitCanvas } from '@/lib/runner'

/** 선수 한 명. steps가 늘 때마다 한 걸음씩 움직인다 */
export function Runner({
  id,
  steps = 0,
  moving = false,
  color,
  className,
}: {
  id: number
  steps?: number
  moving?: boolean
  // 정하지 않으면 번호마다 다른 색을 쓴다
  color?: string
  className?: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const { ctx, width, height } = fitCanvas(canvas.current!)
    drawRunner(ctx, width / 2, height * 0.95, height * 0.88, id, steps * 1.1, moving, color)
  }, [id, steps, moving, color])

  return <canvas ref={canvas} className={className} aria-hidden />
}
