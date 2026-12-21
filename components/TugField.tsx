'use client'

import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { RosterEntry, TugStatus } from '@/lib/protocol'
import { drawRunner, fitCanvas } from '@/lib/runner'

const SKY = '#7cc6ec'
const CLAY = '#b85c2c'
const CHALK = '#fffdf8'
const ROPE = '#ecd9a8'
const ROPE_EDGE = '#8a6a32'
const RIBBON = '#ffd24a'
const TEAM_BODY = ['#f2737f', '#6fa6ec']
// 줄 가운데 표시가 이 비율만큼 움직이면 승패가 난다
const RANGE = 0.3
const LEAN = 0.32

/** 두 팀이 줄을 당기는 운동장. 서버 소식 사이의 움직임은 부드럽게 이어 그린다 */
export function TugField({
  players,
  status,
}: {
  players: RosterEntry[]
  status: RefObject<TugStatus | null>
}) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const teams = ([0, 1] as const).map((team) =>
      players.filter((p) => p.racing && p.team === team),
    )
    let frame = 0
    let last = performance.now()
    let shown = status.current?.pos ?? 0
    const stride = [0, 0]
    const rate = [0, 0]
    let lastTotals = status.current?.totals ?? [0, 0]

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
      last = now
      const { ctx, width, height } = fitCanvas(canvas.current!)
      const current = status.current
      const target = current?.pos ?? 0
      shown += (target - shown) * Math.min(1, dt * 6)

      // 팀마다 얼마나 빨리 당기는지 보고 다리 움직임 속도를 정한다
      const totals = current?.totals ?? [0, 0]
      for (const team of [0, 1]) {
        const gained = Math.max(0, totals[team] - lastTotals[team])
        rate[team] += (gained / Math.max(dt, 0.016) - rate[team]) * Math.min(1, dt * 3)
        if (rate[team] > 1) stride[team] += dt * (7 + Math.min(10, rate[team] / 30))
      }
      lastTotals = totals

      const groundY = height * 0.3
      ctx.fillStyle = SKY
      ctx.fillRect(0, 0, width, groundY)
      ctx.fillStyle = CLAY
      ctx.fillRect(0, groundY, width, height - groundY)

      const mid = width / 2
      const range = width * RANGE
      const ropeY = groundY + (height - groundY) * 0.5
      const knotX = mid + shown * range

      // 가운데 선과 양쪽 승리선
      ctx.fillStyle = CHALK
      ctx.fillRect(mid - 3, groundY, 6, height - groundY)
      ctx.globalAlpha = 0.7
      for (const x of [mid - range, mid + range]) {
        for (let y = groundY; y < height; y += 28) ctx.fillRect(x - 2, y, 4, 16)
      }
      ctx.globalAlpha = 1

      const most = Math.max(1, teams[0].length, teams[1].length)
      const rows = most > 12 ? 3 : most > 4 ? 2 : 1
      const size = Math.max(34, Math.min(110, (height - groundY) * (rows === 1 ? 0.42 : 0.3)))
      const perRow = Math.ceil(most / rows)
      const gap = Math.min(size * 0.75, (width * 0.5 - size) / perRow)

      // 줄 뒤에 선 줄(row)을 먼저, 줄 앞에 선 줄을 나중에 그려 겹침이 자연스럽게 한다
      const rowsToPaint: (() => void)[][] = Array.from({ length: rows }, () => [])
      teams.forEach((members, team) => {
        const facing = team === 0 ? 1 : -1
        members.forEach((member, i) => {
          const row = i % rows
          const col = Math.floor(i / rows)
          const depth = (row - (rows - 1) / 2) * size * 0.32
          const x = knotX - facing * (size * 0.9 + col * gap + (row % 2) * gap * 0.5)
          const y = ropeY + size * 0.35 + depth
          rowsToPaint[row].push(() => {
            ctx.save()
            ctx.translate(x, y)
            ctx.scale(facing, 1)
            ctx.rotate(-LEAN)
            drawRunner(ctx, 0, 0, size, member.id, stride[team] + member.id, rate[team] > 1, TEAM_BODY[team])
            ctx.restore()
          })
        })
      })
      const behindRows = Math.floor(rows / 2)
      rowsToPaint.slice(0, behindRows).forEach((row) => row.forEach((paint) => paint()))

      // 줄
      ctx.lineCap = 'round'
      ctx.strokeStyle = ROPE_EDGE
      ctx.lineWidth = 14
      ctx.beginPath()
      ctx.moveTo(-20, ropeY)
      ctx.lineTo(width + 20, ropeY)
      ctx.stroke()
      ctx.strokeStyle = ROPE
      ctx.lineWidth = 9
      ctx.stroke()

      rowsToPaint.slice(behindRows).forEach((row) => row.forEach((paint) => paint()))

      // 줄 가운데 리본
      ctx.fillStyle = RIBBON
      ctx.strokeStyle = '#1c2742'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(knotX - 16, ropeY - 4)
      ctx.lineTo(knotX + 16, ropeY - 4)
      ctx.lineTo(knotX, ropeY + 46)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [players, status])

  return <canvas ref={canvas} role="img" aria-label="줄다리기 운동장" className="block size-full" />
}
