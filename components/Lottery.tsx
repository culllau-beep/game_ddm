'use client'

import { useEffect, useRef, useState } from 'react'
import { Runner } from '@/components/Runner'
import { playClick, playFanfare } from '@/lib/sound'

export interface LotteryEntry {
  id: number
  rank: number
  name: string
  record: string
}

// 번호가 도는 동안의 간격(ms). 점점 느려지다 멈춘다
const ROLL_DELAYS = Array.from({ length: 26 }, (_, i) => 45 + i * i * 0.35)

/** 0 이상 max 미만의 고른 난수. 특정 번호로 쏠리지 않게 남는 구간은 버린다 */
function randomBelow(max: number) {
  const buf = new Uint32Array(1)
  const limit = Math.floor(0x1_0000_0000 / max) * max
  for (;;) {
    crypto.getRandomValues(buf)
    if (buf[0] < limit) return buf[0] % max
  }
}

/**
 * 이번 경기 참가자의 등수 중에서 번호를 뽑는다.
 * 뽑힌 번호는 다시 나오지 않으며, 관리자 화면을 새로고침해도 기억한다.
 */
export function Lottery({
  entries,
  storageKey,
  onClose,
}: {
  entries: LotteryEntry[]
  storageKey: string
  onClose: () => void
}) {
  const total = entries.length
  const [drawn, setDrawn] = useState<number[]>(() => {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]')
      return Array.isArray(saved) ? saved.filter((n) => Number.isInteger(n)) : []
    } catch {
      return []
    }
  })
  const [shown, setShown] = useState<number | null>(null)
  const [rolling, setRolling] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const remaining = entries.map((e) => e.rank).filter((rank) => !drawn.includes(rank))
  const winner = !rolling && shown !== null ? entries.find((e) => e.rank === shown) : undefined

  useEffect(() => {
    sessionStorage.setItem(storageKey, JSON.stringify(drawn))
  }, [storageKey, drawn])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !rolling) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [rolling, onClose])

  useEffect(() => () => clearTimeout(timer.current), [])

  const draw = () => {
    if (rolling || remaining.length === 0) return
    const pick = remaining[randomBelow(remaining.length)]
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const delays = reduced ? [] : ROLL_DELAYS
    setRolling(true)

    const step = (i: number) => {
      if (i >= delays.length) {
        setShown(pick)
        setDrawn((list) => [...list, pick])
        setRolling(false)
        playFanfare()
        return
      }
      // 돌아가는 동안에는 남은 번호 중 아무거나 보여 준다
      setShown(remaining[randomBelow(remaining.length)])
      playClick()
      timer.current = setTimeout(() => step(i + 1), delays[i])
    }
    step(0)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="번호 추첨"
      className="fixed inset-0 z-20 flex flex-col items-center gap-4 overflow-y-auto bg-ink p-8 text-chalk"
    >
      <header className="flex w-full items-baseline justify-between">
        <h2 className="font-display text-5xl">번호 추첨</h2>
        <p className="text-2xl tabular-nums">
          1번부터 {total}번까지, 남은 번호 {remaining.length}개
        </p>
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4">
        <p
          aria-live="polite"
          className={`font-display text-[32vh] leading-none tabular-nums ${
            winner ? 'animate-pop text-medal' : 'text-chalk'
          }`}
        >
          {shown ?? '?'}
        </p>
        <div className="flex min-h-36 items-center gap-6">
          {winner && (
            <>
              <Runner id={winner.id} className="size-32 shrink-0" />
              <div className="animate-pop">
                <p className="font-display text-7xl">{winner.name}</p>
                <p className="text-2xl tabular-nums">
                  {winner.rank}등, {winner.record}
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex gap-4">
        <button
          autoFocus
          onClick={draw}
          disabled={rolling || remaining.length === 0}
          className="h-20 min-w-72 rounded-2xl bg-flag px-10 font-display text-4xl disabled:opacity-50"
        >
          {remaining.length === 0 ? '모두 뽑았어요' : drawn.length === 0 ? '뽑기' : '한 번 더 뽑기'}
        </button>
        <button
          onClick={onClose}
          disabled={rolling}
          className="h-20 rounded-2xl bg-chalk/15 px-10 font-display text-3xl disabled:opacity-50"
        >
          닫기
        </button>
      </div>

      {drawn.length > 0 && (
        <ol className="flex max-w-full flex-wrap justify-center gap-2 text-lg" aria-label="뽑힌 번호">
          {drawn.map((rank) => (
            <li key={rank} className="rounded-full bg-chalk/15 px-4 py-1 tabular-nums">
              <b className="font-display text-medal">{rank}번</b>{' '}
              {entries.find((e) => e.rank === rank)?.name}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
