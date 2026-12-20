'use client'

import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { RosterEntry, Standing } from '@/lib/protocol'
import { drawRunner, fitCanvas } from '@/lib/runner'

const CHALK = '#fffdf8'
const INK = '#1c2742'
const MEDAL = '#ffd24a'
// 레인이 좁을 때는 선두 몇 명에게만 이름표를 단다
const LABELED = 5
const ROOMY_LANE = 24

interface Pose {
  at: number
  stride: number
}

/** 전원이 달리는 트랙. 서버 소식 사이의 움직임은 부드럽게 이어 그린다 */
export function RaceTrack({
  players,
  standings,
  goal,
}: {
  players: RosterEntry[]
  standings: RefObject<Standing[]>
  goal: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const poses = useRef(new Map<number, Pose>())

  useEffect(() => {
    const racers = players.filter((p) => p.racing)
    const fontFamily = getComputedStyle(canvas.current!).fontFamily
    let frame = 0
    let last = performance.now()

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
      last = now
      const { ctx, width, height } = fitCanvas(canvas.current!)
      const startX = 56
      const finishX = width - 90
      const padTop = 40
      const laneHeight = (height - padTop - 12) / Math.max(1, racers.length)
      const size = Math.min(90, Math.max(30, laneHeight * 1.1))

      // 인원이 많으면 레인 선을 몇 줄씩 묶어 긋는다
      const every = Math.max(1, Math.ceil(26 / laneHeight))
      ctx.fillStyle = 'rgb(255 253 248 / 0.26)'
      for (let i = 0; i <= racers.length; i += every) {
        ctx.fillRect(0, padTop + i * laneHeight, width, 2)
      }
      ctx.fillStyle = CHALK
      ctx.fillRect(startX, 0, 4, height)

      // 체크무늬 결승선
      const cell = 11
      for (let row = 0; row * cell < height; row++) {
        for (let col = 0; col < 2; col++) {
          ctx.fillStyle = (row + col) % 2 ? INK : CHALK
          ctx.fillRect(finishX + col * cell, row * cell, cell, cell)
        }
      }

      const byId = new Map(standings.current.map((s) => [s[0], s]))
      const labels: { x: number; y: number; name: string; rank: number }[] = []

      racers.forEach((racer, lane) => {
        const [, count, rank] = byId.get(racer.id) ?? [racer.id, 0, 0, null]
        const pose = poses.current.get(racer.id) ?? { at: 0, stride: racer.id }
        poses.current.set(racer.id, pose)
        const target = Math.min(1, count / goal)
        const gap = Math.max(0, target - pose.at)
        // 새 경기가 시작되면 출발선으로 바로 되돌린다
        pose.at = target < pose.at ? target : pose.at + gap * Math.min(1, dt * 9)
        const moving = gap > 0.0005
        if (moving) pose.stride += dt * (9 + Math.min(14, gap * 400))

        const x = startX + (finishX - startX) * pose.at
        const y = padTop + (lane + 1) * laneHeight - Math.max(1, (laneHeight - size) / 2)
        drawRunner(ctx, x, y, size, racer.id, pose.stride, moving)

        const shownRank = count > 0 ? rank : 0
        if (laneHeight >= ROOMY_LANE || (shownRank >= 1 && shownRank <= LABELED)) {
          labels.push({ x, y: y - size * 0.5, name: racer.name, rank: shownRank })
        }
      })

      // 이름표는 선수들에게 가리지 않게 나중에, 선두가 가장 위로 오게 그린다
      ctx.textBaseline = 'middle'
      labels.sort((a, b) => (a.rank || 999) - (b.rank || 999))
      const placed: { left: number; y: number; w: number; h: number }[] = []
      for (const { x, y: wantedY, name, rank } of labels) {
        const top = rank >= 1 && rank <= 3
        const px = top ? 20 : 16
        const text = rank ? `${rank} ${name}` : name
        ctx.font = `${px}px ${fontFamily}`
        const w = ctx.measureText(text).width + px
        const h = px * 1.5
        // 출발 직후에는 뒤쪽 자리가 없어 앞쪽에 붙인다
        const behind = x - size * 0.55 - w
        let left = behind < 4 ? x + size * 0.45 : behind
        const y = wantedY
        // 앞선 사람의 이름표와 겹치면 그 왼쪽(출발 직후에는 오른쪽)으로 비켜 선다
        for (let tries = 0; tries < LABELED; tries++) {
          const hit = placed.find(
            (p) => Math.abs(p.y - y) < (p.h + h) / 2 && left < p.left + p.w && p.left < left + w,
          )
          if (!hit) break
          left = behind < 4 || hit.left - w - 4 < 4 ? hit.left + hit.w + 4 : hit.left - w - 4
        }
        placed.push({ left, y, w, h })
        ctx.fillStyle = rank === 1 ? MEDAL : top ? CHALK : 'rgb(28 39 66 / 0.85)'
        ctx.beginPath()
        ctx.roundRect(left, y - h / 2, w, h, h / 2)
        ctx.fill()
        ctx.fillStyle = top ? INK : CHALK
        ctx.fillText(text, left + px / 2, y + 1)
      }
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [players, standings, goal])

  return (
    <canvas
      ref={canvas}
      role="img"
      className="block size-full font-display"
      aria-label="달리기 트랙"
    />
  )
}
