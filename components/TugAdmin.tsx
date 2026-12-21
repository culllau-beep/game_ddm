'use client'

import type { RefObject } from 'react'
import { Countdown } from '@/components/Countdown'
import { JoinQr, joinUrlFor } from '@/components/JoinQr'
import { Runner } from '@/components/Runner'
import { TugField } from '@/components/TugField'
import { TEAMS, TUG_DURATIONS } from '@/lib/protocol'
import type { ClientMessage, HostMessage, RosterEntry, TugStatus } from '@/lib/protocol'
import { playTick } from '@/lib/sound'

type HostState = Extract<HostMessage, { t: 'host' }>
type TugTick = Extract<HostMessage, { t: 'tugTick' }>
type Send = (message: ClientMessage) => void

const TEAM_BG = ['bg-team0', 'bg-team1']
const TEAM_TEXT = ['text-team0', 'text-team1']
const TEAM_BODY = ['#f2737f', '#6fa6ec']

function NameChip({ player, send }: { player: RosterEntry; send: Send }) {
  const kick = () => {
    if (confirm(`${player.name} 님을 내보낼까요?`)) send({ t: 'kick', id: player.id })
  }
  return (
    <li>
      <button
        onClick={kick}
        title="눌러서 내보내기"
        className={`h-10 rounded-full px-4 text-lg font-semibold ${
          player.online ? 'bg-chalk' : 'bg-chalk/40 line-through'
        }`}
      >
        {player.name}
      </button>
    </li>
  )
}

/** 줄다리기 대기 화면: 참가자가 휴대폰에서 팀을 고른다 */
export function TugLobby({ host, send }: { host: HostState; send: Send }) {
  const url = joinUrlFor(host.joinUrl)
  const online = host.players.filter((p) => p.online)
  const teams = ([0, 1] as const).map((team) => host.players.filter((p) => p.team === team))
  const ready = teams.map((members) => members.filter((p) => p.online).length)
  const undecided = host.players.filter((p) => p.team === null)

  return (
    <>
      <div className="bunting shrink-0" aria-hidden />
      <main className="flex min-h-0 flex-1 flex-col gap-6 p-8">
        <header className="flex items-center gap-6">
          <JoinQr url={url} className="size-28 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-5xl">줄다리기</h1>
            <p className="mt-1 text-xl font-semibold">
              휴대폰에서 우리 팀을 고르세요. 팀 인원이 많을수록 힘이 세져요.
            </p>
            <p className="font-mono text-base break-all">{url}</p>
          </div>
          <button
            onClick={() => send({ t: 'mode', mode: 'race' })}
            className="h-14 shrink-0 rounded-xl bg-chalk/50 px-6 font-display text-xl"
          >
            달리기로 돌아가기
          </button>
          <button
            onClick={() => send({ t: 'mode', mode: 'relay' })}
            className="h-14 shrink-0 rounded-xl bg-chalk/50 px-6 font-display text-xl"
          >
            이어달리기로
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-2 gap-6">
          {teams.map((members, team) => (
            <section key={team} className="flex min-h-0 flex-col overflow-hidden rounded-3xl bg-chalk/40">
              <h2
                className={`flex items-baseline justify-between px-6 py-4 font-display text-4xl text-chalk ${TEAM_BG[team]}`}
              >
                {TEAMS[team]}
                <span className="text-3xl tabular-nums">{ready[team]}명</span>
              </h2>
              <ul className="flex min-h-0 flex-1 flex-wrap content-start gap-2 overflow-y-auto p-4">
                {members.map((p) => (
                  <NameChip key={p.id} player={p} send={send} />
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <p className="min-w-0 flex-1 text-lg">
            {undecided.length > 0
              ? `아직 팀을 안 고른 사람 ${undecided.length}명: ${undecided
                  .slice(0, 12)
                  .map((p) => p.name)
                  .join(', ')}${undecided.length > 12 ? ' 외' : ''}`
              : `전체 ${online.length}명이 팀을 골랐어요.`}
          </p>
          <fieldset className="flex gap-2">
            <legend className="sr-only">줄다리기 시간</legend>
            {TUG_DURATIONS.map((ms) => (
              <label
                key={ms}
                className="flex h-18 cursor-pointer flex-col items-center justify-center rounded-2xl bg-chalk/50 px-5 has-checked:bg-ink has-checked:text-chalk has-focus-visible:outline-3"
              >
                <input
                  type="radio"
                  name="tugTime"
                  className="sr-only"
                  checked={host.limitMs === ms}
                  onChange={() => send({ t: 'tugTime', ms })}
                />
                <span className="font-display text-3xl leading-tight tabular-nums">{ms / 1000}</span>
                <span className="text-sm">초</span>
              </label>
            ))}
          </fieldset>
          <button
            disabled={ready[0] === 0 || ready[1] === 0}
            onClick={() => send({ t: 'start' })}
            className="h-18 min-w-72 rounded-2xl bg-ink px-10 font-display text-3xl text-chalk disabled:opacity-50"
          >
            줄다리기 시작
          </button>
        </div>
      </main>
    </>
  )
}

function TeamScore({ team, tug, align }: { team: 0 | 1; tug: TugTick | null; align: string }) {
  return (
    <div className={`flex flex-col ${align}`}>
      <span className={`rounded-full px-5 py-1 font-display text-3xl text-chalk ${TEAM_BG[team]}`}>
        {TEAMS[team]} <span className="text-2xl tabular-nums">{tug?.members[team] ?? 0}명</span>
      </span>
      <span className="mt-1 font-display text-6xl tabular-nums">
        {(tug?.totals[team] ?? 0).toLocaleString()}
      </span>
    </div>
  )
}

/** 줄다리기 경기 화면 */
export function TugRace({
  host,
  tug,
  status,
  send,
}: {
  host: HostState
  tug: TugTick | null
  status: RefObject<TugStatus | null>
  send: Send
}) {
  const remain = Math.max(0, Math.ceil((host.limitMs - (tug?.elapsedMs ?? 0)) / 1000))

  return (
    <main className="relative min-h-0 flex-1">
      <TugField players={host.players} status={status} />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-6 text-ink">
        <TeamScore team={0} tug={tug} align="items-start" />
        <div className="flex flex-col items-center">
          <span className="font-display text-7xl tabular-nums">{remain}</span>
          <span className="text-lg font-semibold">초 남음</span>
        </div>
        <TeamScore team={1} tug={tug} align="items-end" />
      </div>
      <button
        disabled={host.phase !== 'racing'}
        onClick={() => send({ t: 'end' })}
        className="absolute right-6 bottom-6 h-14 rounded-xl bg-ink/80 px-6 font-display text-xl text-chalk disabled:opacity-40"
      >
        여기서 마감하기
      </button>
      {host.phase === 'countdown' && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink/55 text-[40vh] text-chalk">
          <Countdown remainMs={host.remainMs} onTick={playTick} />
        </div>
      )}
    </main>
  )
}

/** 줄다리기 결과 화면 */
export function TugResults({
  host,
  tug,
  send,
}: {
  host: HostState
  tug: TugTick | null
  send: Send
}) {
  const names = new Map(host.players.map((p) => [p.id, p.name]))
  const winner = tug?.winner ?? 'draw'
  const banner = winner === 'draw' ? 'bg-ink' : TEAM_BG[winner]

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-6 p-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-display text-5xl">줄다리기 결과</h1>
        <div className="flex gap-3">
          <button
            onClick={() => send({ t: 'lobby' })}
            className="h-14 rounded-xl bg-flag px-8 font-display text-2xl text-chalk"
          >
            게임 재시작
          </button>
          <button
            onClick={() => send({ t: 'mode', mode: 'race' })}
            className="h-14 rounded-xl bg-ink px-8 font-display text-2xl text-chalk"
          >
            달리기로 넘어가기
          </button>
          <button
            onClick={() => send({ t: 'mode', mode: 'relay' })}
            className="h-14 rounded-xl bg-team0 px-8 font-display text-2xl text-chalk"
          >
            이어달리기로 넘어가기
          </button>
        </div>
      </header>

      <section
        className={`flex flex-col items-center gap-2 rounded-3xl py-8 text-chalk ${banner}`}
        aria-live="polite"
      >
        <p className="animate-pop font-display text-8xl">
          {winner === 'draw' ? '무승부!' : `${TEAMS[winner]} 승리!`}
        </p>
        <p className="font-display text-4xl tabular-nums">
          {TEAMS[0]} {(tug?.totals[0] ?? 0).toLocaleString()} : {(tug?.totals[1] ?? 0).toLocaleString()}{' '}
          {TEAMS[1]}
        </p>
      </section>

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-6">
        {([0, 1] as const).map((team) => (
          <section key={team} className="flex flex-col gap-3 rounded-3xl bg-chalk p-6">
            <h2 className={`font-display text-3xl ${TEAM_TEXT[team]}`}>
              {TEAMS[team]} 힘센 사람 <span className="text-xl text-ink">({tug?.members[team] ?? 0}명 참가)</span>
            </h2>
            <ol className="flex flex-col gap-2">
              {(tug?.best[team] ?? []).map(([id, count], i) => (
                <li key={id} className="flex items-center gap-3 text-2xl">
                  <span className="w-8 font-display tabular-nums">{i + 1}</span>
                  <Runner id={id} color={TEAM_BODY[team]} className="size-12 shrink-0" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{names.get(id)}</span>
                  <span className="tabular-nums">{count}번</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </main>
  )
}
