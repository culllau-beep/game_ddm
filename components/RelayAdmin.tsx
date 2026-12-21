'use client'

import { useEffect, useRef, useState } from 'react'
import { Countdown } from '@/components/Countdown'
import { JoinQr, joinUrlFor } from '@/components/JoinQr'
import { Runner } from '@/components/Runner'
import { RELAY_DISTANCES, RELAY_LEGS, TEAMS, zoneName } from '@/lib/protocol'
import type { ClientMessage, HostMessage, RosterEntry, Team } from '@/lib/protocol'
import { playTick } from '@/lib/sound'

type HostState = Extract<HostMessage, { t: 'host' }>
type RelayTick = Extract<HostMessage, { t: 'relayTick' }>
type Send = (message: ClientMessage) => void

const TEAM_BG = ['bg-team0', 'bg-team1']
const TEAM_SOFT = ['bg-team0-soft', 'bg-team1-soft']
const TEAM_TEXT = ['text-team0', 'text-team1']
const TEAM_BODY = ['#f2737f', '#6fa6ec']
// 화면에 남기는 바통 터치 알림 시간
const HANDOFF_MS = 1800

const seconds = (ms: number) => (ms / 1000).toFixed(1)

function ModeLinks({ send, className }: { send: Send; className?: string }) {
  return (
    <div className={`flex shrink-0 gap-3 ${className ?? ''}`}>
      <button
        onClick={() => send({ t: 'mode', mode: 'race' })}
        className="h-14 rounded-xl bg-ink px-6 font-display text-xl text-chalk"
      >
        달리기로 넘어가기
      </button>
      <button
        onClick={() => send({ t: 'mode', mode: 'tug' })}
        className="h-14 rounded-xl bg-team1 px-6 font-display text-xl text-chalk"
      >
        줄다리기로 넘어가기
      </button>
    </div>
  )
}

/** 이어달리기 대기 화면: 교구별 구역 명단과 구간 거리 고르기 */
export function RelayLobby({ host, send }: { host: HostState; send: Send }) {
  const url = joinUrlFor(host.joinUrl)
  const ready = (p: RosterEntry) => p.online && p.team !== null && p.leg !== null
  const teamReady = ([0, 1] as const).map((team) =>
    host.players.some((p) => ready(p) && p.team === team),
  )
  const undecided = host.players.filter((p) => p.online && (p.team === null || p.leg === null))

  const kick = (p: RosterEntry) => {
    if (confirm(`${p.name} 님을 내보낼까요?`)) send({ t: 'kick', id: p.id })
  }

  return (
    <>
      <div className="bunting shrink-0" aria-hidden />
      <main className="flex min-h-0 flex-1 flex-col gap-5 p-8">
        <header className="flex items-center gap-6">
          <JoinQr url={url} className="size-28 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-5xl">구역 이어달리기</h1>
            <p className="mt-1 text-xl font-semibold">
              11구역부터 15구역(21구역부터 25구역)까지 차례로 바통을 넘겨요. 구간 거리는 구역 인원에
              맞춰져요.
            </p>
            <p className="font-mono text-base break-all">{url}</p>
          </div>
          <ModeLinks send={send} />
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-2 gap-6">
          {([0, 1] as const).map((team) => (
            <section
              key={team}
              className="flex min-h-0 flex-col overflow-hidden rounded-3xl bg-chalk/40"
            >
              <h2
                className={`flex items-baseline justify-between px-6 py-3 font-display text-4xl text-chalk ${TEAM_BG[team]}`}
              >
                {TEAMS[team]}
                <span className="text-3xl tabular-nums">
                  {host.players.filter((p) => ready(p) && p.team === team).length}명
                </span>
              </h2>
              <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
                {Array.from({ length: RELAY_LEGS }, (_, leg) => {
                  const members = host.players.filter((p) => p.team === team && p.leg === leg)
                  const online = members.filter((p) => p.online).length
                  return (
                    <li key={leg} className="flex items-start gap-3 rounded-2xl bg-chalk/60 p-2">
                      <span
                        className={`flex h-10 w-24 shrink-0 items-center justify-center rounded-xl font-display text-2xl ${
                          online > 0 ? `${TEAM_BG[team]} text-chalk` : 'bg-ink/15'
                        }`}
                      >
                        {zoneName(team, leg)}
                      </span>
                      <span className="w-12 shrink-0 pt-1.5 font-display text-2xl tabular-nums">
                        {online}명
                      </span>
                      <ul className="flex min-w-0 flex-1 flex-wrap gap-1">
                        {members.length === 0 && (
                          <li className="pt-2 text-base">없으면 앞 구역이 대신 뛰어요</li>
                        )}
                        {members.map((p) => (
                          <li key={p.id}>
                            <button
                              onClick={() => kick(p)}
                              title="눌러서 내보내기"
                              className={`h-9 rounded-full px-3 text-base font-semibold ${
                                p.online ? 'bg-chalk' : 'bg-chalk/40 line-through'
                              }`}
                            >
                              {p.name}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <p className="min-w-0 flex-1 text-lg">
            {undecided.length > 0
              ? `아직 구역을 안 고른 사람 ${undecided.length}명: ${undecided
                  .slice(0, 12)
                  .map((p) => p.name)
                  .join(', ')}${undecided.length > 12 ? ' 외' : ''}`
              : '모두 구역을 골랐어요.'}
          </p>
          <fieldset className="flex gap-2">
            <legend className="sr-only">구간 거리</legend>
            {RELAY_DISTANCES.map((per, i) => (
              <label
                key={per}
                className="flex h-18 cursor-pointer flex-col items-center justify-center rounded-2xl bg-chalk/50 px-5 has-checked:bg-ink has-checked:text-chalk has-focus-visible:outline-3"
              >
                <input
                  type="radio"
                  name="relayPer"
                  className="sr-only"
                  checked={host.relayPer === per}
                  onChange={() => send({ t: 'relayDistance', per })}
                />
                <span className="font-display text-2xl leading-tight">
                  {['짧게', '보통', '길게'][i]}
                </span>
                <span className="text-sm tabular-nums">1인당 {per}번</span>
              </label>
            ))}
          </fieldset>
          <button
            disabled={!teamReady[0] || !teamReady[1]}
            onClick={() => send({ t: 'start' })}
            className="h-18 min-w-72 rounded-2xl bg-flag px-10 font-display text-3xl text-chalk disabled:opacity-50"
          >
            이어달리기 시작
          </button>
        </div>
      </main>
    </>
  )
}

/** 교구 하나의 달리기 길. 다섯 구간으로 나뉘고 주자가 바통을 이어 달린다 */
function Lane({ team, relay, handoff }: { team: Team; relay: RelayTick | null; handoff: string | null }) {
  const leg = relay?.leg[team] ?? 0
  const length = relay?.length[team] ?? 0
  const progress = relay?.progress[team] ?? 0
  const share = length > 0 ? progress / length : 0
  const runners = relay?.runners[team] ?? []
  const splits = relay?.splits[team] ?? []
  const finished = leg >= RELAY_LEGS
  const runner = runners[leg]
  const where = finished ? 100 : ((leg + share) / RELAY_LEGS) * 100
  const members = runner === undefined ? 0 : (relay?.members[team][runner] ?? 0)

  return (
    <section className="relative flex min-h-0 flex-1 flex-col justify-center gap-3 px-8">
      <div className="flex items-end justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <span className={`rounded-full px-5 py-1 font-display text-3xl text-chalk ${TEAM_BG[team]}`}>
            {TEAMS[team]}
          </span>
          <span className="font-display text-4xl text-chalk">
            {finished
              ? `결승선 통과! ${seconds(splits.at(-1) ?? 0)}초`
              : runner === undefined
                ? ''
                : `${zoneName(team, runner)} 달리는 중`}
          </span>
          {!finished && runner !== undefined && (
            <span className="text-xl text-chalk/80 tabular-nums">
              {relay?.stalled[team] ? '연결이 끊겨 교구 전체가 달려요' : `${members}명`}
            </span>
          )}
        </div>
        {!finished && (
          <span className="font-display text-4xl text-chalk tabular-nums">
            {progress} <span className="text-2xl">/ {length}</span>
          </span>
        )}
      </div>

      <div className="relative pt-[clamp(4rem,12vh,8rem)]">
        <div
          className="absolute bottom-[calc(4rem+4px)] z-10 -translate-x-1/2 transition-[left] duration-100 ease-linear"
          style={{ left: `${where}%` }}
        >
          <Runner
            id={team + 1}
            steps={leg * 1000 + progress}
            moving={!finished && progress > 0}
            color={TEAM_BODY[team]}
            className="size-[clamp(4rem,12vh,8rem)]"
          />
        </div>
        <div className="grid grid-cols-5 overflow-hidden rounded-2xl border-4 border-chalk">
          {Array.from({ length: RELAY_LEGS }, (_, i) => {
            const fill = i < leg ? 1 : i === leg ? share : 0
            const zone = runners[i] ?? i
            const covered = zone !== i
            return (
              <div
                key={i}
                className={`relative h-16 border-chalk/80 ${i > 0 ? 'border-l-4 border-dashed' : ''} ${TEAM_SOFT[team]}`}
              >
                <div
                  className={`absolute inset-y-0 left-0 w-full origin-left transition-transform duration-100 ease-linear ${TEAM_BG[team]}`}
                  style={{ transform: `scaleX(${fill})` }}
                />
                <span className="absolute inset-0 flex flex-col items-center justify-center font-display text-chalk">
                  <span className="text-2xl leading-none">
                    {zoneName(team, zone)}
                    {covered && <span className="text-base"> (대신)</span>}
                  </span>
                  {splits[i] !== undefined && (
                    <span className="text-base tabular-nums">
                      {seconds(splits[i] - (splits[i - 1] ?? 0))}초
                    </span>
                  )}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {handoff && (
        <p
          key={handoff}
          className={`animate-pop pointer-events-none absolute inset-x-0 top-1/2 z-20 mx-auto w-fit -translate-y-1/2 rounded-3xl px-12 py-4 font-display text-7xl text-chalk shadow-xl ${TEAM_BG[team]}`}
        >
          {handoff}
        </p>
      )}
    </section>
  )
}

/** 바통이 넘어가는 순간 "12구역 출발!"을 잠깐 띄운다 */
function useHandoff(relay: RelayTick | null, team: Team) {
  const [text, setText] = useState<string | null>(null)
  const last = useRef<number | null>(null)
  const leg = relay?.leg[team] ?? 0
  const runner = relay?.runners[team][leg]

  useEffect(() => {
    const before = last.current
    last.current = leg
    if (before === null || leg <= before || leg >= RELAY_LEGS || runner === undefined) return
    setText(`${zoneName(team, runner)} 출발!`)
    const timer = setTimeout(() => setText(null), HANDOFF_MS)
    return () => clearTimeout(timer)
  }, [leg, runner, team])

  return text
}

/** 이어달리기 경기 화면: 위는 1교구, 아래는 2교구 */
export function RelayRace({
  host,
  relay,
  send,
}: {
  host: HostState
  relay: RelayTick | null
  send: Send
}) {
  const elapsed = relay?.elapsedMs ?? 0
  const remain = Math.max(0, Math.ceil((host.limitMs - elapsed) / 1000))
  const handoffs = [useHandoff(relay, 0), useHandoff(relay, 1)]

  return (
    <main className="relative flex min-h-0 flex-1 flex-col bg-clay">
      <header className="flex items-center justify-between bg-ink px-8 py-3 text-chalk">
        <h1 className="font-display text-4xl">구역 이어달리기</h1>
        <p className="font-display text-5xl tabular-nums">{seconds(elapsed)}</p>
        <div className="flex items-center gap-4">
          <span className="text-lg tabular-nums">{remain}초 뒤 자동 마감</span>
          <button
            disabled={host.phase !== 'racing'}
            onClick={() => send({ t: 'end' })}
            className="h-12 rounded-xl bg-chalk/15 px-5 font-display text-xl disabled:opacity-40"
          >
            여기서 마감하기
          </button>
        </div>
      </header>
      <Lane team={0} relay={relay} handoff={handoffs[0]} />
      <div className="h-2 shrink-0 bg-chalk/70" />
      <Lane team={1} relay={relay} handoff={handoffs[1]} />
      {host.phase === 'countdown' && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink/55 text-[40vh] text-chalk">
          <Countdown remainMs={host.remainMs} onTick={playTick} />
        </div>
      )}
    </main>
  )
}

/** 이어달리기 결과 화면 */
export function RelayResults({
  host,
  relay,
  send,
}: {
  host: HostState
  relay: RelayTick | null
  send: Send
}) {
  const names = new Map(host.players.map((p) => [p.id, p.name]))
  const winner = relay?.winner ?? 'draw'
  const banner = winner === 'draw' ? 'bg-ink' : TEAM_BG[winner]
  const finishMs = winner === 'draw' ? undefined : relay?.splits[winner][RELAY_LEGS - 1]

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-6 p-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-display text-5xl">이어달리기 결과</h1>
        <div className="flex gap-3">
          <button
            onClick={() => send({ t: 'lobby' })}
            className="h-14 rounded-xl bg-flag px-8 font-display text-2xl text-chalk"
          >
            게임 재시작
          </button>
          <ModeLinks send={send} />
        </div>
      </header>

      <section
        className={`flex flex-col items-center gap-2 rounded-3xl py-6 text-chalk ${banner}`}
        aria-live="polite"
      >
        <p className="animate-pop font-display text-8xl">
          {winner === 'draw' ? '무승부!' : `${TEAMS[winner]} 승리!`}
        </p>
        <p className="font-display text-3xl tabular-nums">
          {finishMs !== undefined
            ? `기록 ${seconds(finishMs)}초`
            : '시간이 다 되어 더 멀리 간 교구가 이겼어요'}
        </p>
      </section>

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-6 overflow-y-auto">
        {([0, 1] as const).map((team) => {
          const runners = relay?.runners[team] ?? []
          const splits = relay?.splits[team] ?? []
          return (
            <section key={team} className="flex flex-col gap-4 rounded-3xl bg-chalk p-6">
              <h2 className={`font-display text-3xl ${TEAM_TEXT[team]}`}>{TEAMS[team]} 구간 기록</h2>
              <ol className="grid grid-cols-5 gap-2 text-center">
                {Array.from({ length: RELAY_LEGS }, (_, i) => (
                  <li key={i} className={`rounded-xl py-2 ${TEAM_SOFT[team]}`}>
                    <p className="font-display text-xl">{zoneName(team, runners[i] ?? i)}</p>
                    <p className="text-lg tabular-nums">
                      {splits[i] !== undefined
                        ? `${seconds(splits[i] - (splits[i - 1] ?? 0))}초`
                        : '-'}
                    </p>
                  </li>
                ))}
              </ol>
              <h3 className="font-display text-2xl">빨리 두드린 사람</h3>
              <ol className="flex flex-col gap-2">
                {(relay?.best[team] ?? []).map(([id, count], i) => (
                  <li key={id} className="flex items-center gap-3 text-2xl">
                    <span className="w-8 font-display tabular-nums">{i + 1}</span>
                    <Runner id={id} color={TEAM_BODY[team]} className="size-11 shrink-0" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{names.get(id)}</span>
                    <span className="tabular-nums">{count}번</span>
                  </li>
                ))}
              </ol>
            </section>
          )
        })}
      </div>
    </main>
  )
}
