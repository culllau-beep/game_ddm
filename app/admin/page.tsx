'use client'

import { useRef, useState } from 'react'
import type { FormEvent, RefObject } from 'react'
import { Countdown } from '@/components/Countdown'
import { GameTabs } from '@/components/GameTabs'
import { HostTool } from '@/components/HostTools'
import type { Tool } from '@/components/HostTools'
import { JoinQr, joinUrlFor } from '@/components/JoinQr'
import { Lottery } from '@/components/Lottery'
import { QuizLobby, QuizRace, QuizResults } from '@/components/QuizAdmin'
import { RaceTrack } from '@/components/RaceTrack'
import { RelayLobby, RelayRace, RelayResults } from '@/components/RelayAdmin'
import { Runner } from '@/components/Runner'
import { TugLobby, TugRace, TugResults } from '@/components/TugAdmin'
import { GOALS, TEAMS } from '@/lib/protocol'
import type { ClientMessage, HostMessage, RosterEntry, Standing, TugStatus } from '@/lib/protocol'
import { playFanfare, playFinish, playGo, playTick, unlockSound } from '@/lib/sound'
import { useSocket } from '@/lib/useSocket'

const PIN_KEY = 'dadada-pin'
// 대기 화면 명단의 캐릭터를 교구 색으로 칠한다
const TEAM_BODY = ['#f2737f', '#6fa6ec']

type HostState = Extract<HostMessage, { t: 'host' }>
type Tick = Extract<HostMessage, { t: 'tick' }>
type TugTick = Extract<HostMessage, { t: 'tugTick' }>
type RelayTick = Extract<HostMessage, { t: 'relayTick' }>
type QuizTick = Extract<HostMessage, { t: 'quizTick' }>
type Send = (message: ClientMessage) => void

const seconds = (ms: number) => (ms / 1000).toFixed(2)

export default function AdminPage() {
  const [host, setHost] = useState<HostState | null>(null)
  const [tick, setTick] = useState<Tick>({ t: 'tick', elapsedMs: 0, standings: [] })
  const [error, setError] = useState('')
  // 서버가 관리자 번호를 요구할 때만 입력 칸을 보여 준다
  const [needPin, setNeedPin] = useState(false)
  const tried = useRef('')
  const [tug, setTug] = useState<TugTick | null>(null)
  const [relay, setRelay] = useState<RelayTick | null>(null)
  const [quiz, setQuiz] = useState<QuizTick | null>(null)
  // 만보기·몸으로 말해요·타이머는 관리자 화면 안에서만 바뀐다
  const [tool, setTool] = useState<Tool | null>(null)
  const quizStage = useRef<string | null>(null)
  const relayLegs = useRef<[number, number] | null>(null)
  const standings = useRef<Standing[]>([])
  const tugStatus = useRef<TugStatus | null>(null)
  const phase = useRef<HostState['phase'] | null>(null)
  const finishers = useRef(0)

  const { online, send } = useSocket<HostMessage>({
    // 관리자 번호를 쓰지 않는 서버면 빈 번호로 바로 들어간다
    onOpen: (sendNow) => {
      tried.current = sessionStorage.getItem(PIN_KEY) ?? ''
      sendNow({ t: 'auth', pin: tried.current })
    },
    onMessage: (message) => {
      if (message.t === 'denied') {
        sessionStorage.removeItem(PIN_KEY)
        setHost(null)
        setNeedPin(true)
        setError(tried.current ? '번호가 맞지 않아요. 서버 창에 표시된 번호를 확인해 주세요.' : '')
      }
      if (message.t === 'host') {
        if (phase.current === 'countdown' && message.phase === 'racing') playGo()
        if (phase.current === 'racing' && message.phase === 'results') playFanfare()
        phase.current = message.phase
        setHost(message)
        setError('')
      }
      if (message.t === 'tick') {
        const done = message.standings.filter((s) => s[3] !== null).length
        // 상위 세 명이 들어올 때만 도착 소리를 낸다
        if (done > finishers.current && finishers.current < 3) playFinish()
        finishers.current = done
        standings.current = message.standings
        setTick(message)
      }
      if (message.t === 'tugTick') {
        tugStatus.current = message
        setTug(message)
      }
      if (message.t === 'quizTick') {
        // 정답을 공개하는 순간 소리를 낸다
        if (quizStage.current !== 'reveal' && message.stage === 'reveal') playFinish()
        quizStage.current = message.stage
        setQuiz(message)
      }
      if (message.t === 'relayTick') {
        // 바통이 넘어갈 때마다 소리를 낸다. 마지막 구간은 결과 화면의 팡파르로 대신한다
        const before = relayLegs.current
        const handed = before && message.leg.some((leg, team) => leg > before[team] && leg < 5)
        if (handed) playFinish()
        relayLegs.current = message.leg
        setRelay(message)
      }
    },
  })

  if (!host && !needPin) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-6">
        <p className="font-display text-3xl">관리자 화면을 여는 중</p>
      </main>
    )
  }

  if (!host) {
    const submit = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      unlockSound()
      const pin = String(new FormData(event.currentTarget).get('pin')).trim()
      tried.current = pin
      sessionStorage.setItem(PIN_KEY, pin)
      setError('')
      send({ t: 'auth', pin })
    }
    return (
      <main className="flex min-h-dvh items-center justify-center px-6">
        <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4">
          <h1 className="font-display text-4xl">관리자 입장</h1>
          <label htmlFor="pin" className="text-lg">
            서버 창에 표시된 관리자 번호
          </label>
          <input
            id="pin"
            name="pin"
            type="password"
            autoComplete="off"
            className="h-14 rounded-xl bg-chalk px-4 text-2xl"
          />
          <p role="alert" className="min-h-6 font-semibold text-flag-dark">
            {error}
          </p>
          <button
            disabled={!online}
            className="h-14 rounded-xl bg-ink font-display text-2xl text-chalk disabled:opacity-60"
          >
            {online ? '들어가기' : '연결하는 중'}
          </button>
        </form>
      </main>
    )
  }

  return (
    <div className="flex h-dvh flex-col" onPointerDown={unlockSound}>
      {!online && (
        <p role="status" className="bg-flag py-2 text-center text-lg text-chalk">
          서버와 연결이 끊겼어요. 다시 연결하는 중
        </p>
      )}
      {(host.phase === 'lobby' || tool) && (
        <GameTabs mode={host.mode} tool={tool} onTool={setTool} send={send} />
      )}
      {tool && <HostTool tool={tool} />}
      {!tool && host.mode === 'quiz' && (
        <>
          {host.phase === 'lobby' && <QuizLobby host={host} send={send} />}
          {(host.phase === 'countdown' || host.phase === 'racing') && (
            <QuizRace host={host} quiz={quiz} send={send} />
          )}
          {host.phase === 'results' && <QuizResults host={host} quiz={quiz} send={send} />}
        </>
      )}
      {!tool && host.mode === 'race' && (
        <>
          {host.phase === 'lobby' && <Lobby host={host} send={send} />}
          {(host.phase === 'countdown' || host.phase === 'racing') && (
            <Race host={host} tick={tick} standings={standings} send={send} />
          )}
          {host.phase === 'results' && <Results host={host} tick={tick} send={send} />}
        </>
      )}
      {!tool && host.mode === 'tug' && (
        <>
          {host.phase === 'lobby' && <TugLobby host={host} send={send} />}
          {(host.phase === 'countdown' || host.phase === 'racing') && (
            <TugRace host={host} tug={tug} status={tugStatus} send={send} />
          )}
          {host.phase === 'results' && <TugResults host={host} tug={tug} send={send} />}
        </>
      )}
      {!tool && host.mode === 'relay' && (
        <>
          {host.phase === 'lobby' && <RelayLobby host={host} send={send} />}
          {(host.phase === 'countdown' || host.phase === 'racing') && (
            <RelayRace host={host} relay={relay} send={send} />
          )}
          {host.phase === 'results' && <RelayResults host={host} relay={relay} send={send} />}
        </>
      )}
    </div>
  )
}

function Lobby({ host, send }: { host: HostState; send: Send }) {
  const online = host.players.filter((p) => p.online).length
  const joinUrl = joinUrlFor(host.joinUrl)

  const kick = (p: RosterEntry) => {
    if (confirm(`${p.name} 님을 내보낼까요?`)) send({ t: 'kick', id: p.id })
  }

  const clear = () => {
    if (confirm('참가자를 모두 내보낼까요? 다시 입장해야 합니다.')) send({ t: 'clear' })
  }

  return (
    <>
      <div className="bunting shrink-0" aria-hidden />
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-10 overflow-y-auto p-8 lg:grid-cols-[minmax(300px,28vw)_1fr] lg:overflow-hidden">
        <section className="flex min-h-0 flex-col gap-4">
          <h1 className="font-display text-5xl xl:text-6xl">동대문 운동회</h1>
          <JoinQr
            url={joinUrl}
            className="max-h-[60vh] w-full max-w-md self-start rounded-3xl object-contain"
          />
          <p className="text-xl font-semibold">휴대폰 카메라로 찍고 이름과 구역을 고르면 입장돼요</p>
          <p className="font-mono text-lg break-all">{joinUrl}</p>
        </section>

        <section className="flex min-h-0 flex-col gap-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-4xl tabular-nums">
              참가자 {online}명
              <span className="ml-4 text-2xl">
                <span className="text-team0">
                  {TEAMS[0]} {host.players.filter((p) => p.online && p.team === 0).length}
                </span>
                {' · '}
                <span className="text-team1">
                  {TEAMS[1]} {host.players.filter((p) => p.online && p.team === 1).length}
                </span>
              </span>
            </h2>
            <div className="flex items-baseline gap-6">
              {host.players.length > 0 && (
                <button onClick={clear} className="text-lg underline underline-offset-4">
                  모두 내보내기
                </button>
              )}
            </div>
          </div>

          <ul className="flex min-h-40 flex-1 flex-wrap content-start gap-2 overflow-y-auto p-1">
            {host.players.length === 0 && (
              <li className="text-xl">아직 아무도 없어요. 이 화면을 크게 띄워 QR 코드를 보여 주세요.</li>
            )}
            {host.players.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => kick(p)}
                  title={p.online ? '눌러서 내보내기' : '연결이 끊긴 참가자. 눌러서 내보내기'}
                  className={`flex h-11 items-center gap-1 rounded-full pr-4 pl-2 text-lg font-semibold ${
                    p.online ? 'bg-chalk' : 'bg-chalk/40 line-through'
                  }`}
                >
                  <Runner
                    id={p.id}
                    color={p.team === null ? undefined : TEAM_BODY[p.team]}
                    className="size-9"
                  />
                  {p.name}
                </button>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-4">
            <fieldset className="flex gap-2">
              <legend className="sr-only">경기 길이</legend>
              {GOALS.map((taps) => (
                <label
                  key={taps}
                  className="relative flex h-18 cursor-pointer flex-col items-center justify-center rounded-2xl bg-chalk/50 px-5 has-checked:bg-ink has-checked:text-chalk has-focus-visible:outline-3"
                >
                  <input
                    type="radio"
                    name="goal"
                    className="sr-only"
                    checked={host.goal === taps}
                    onChange={() => send({ t: 'goal', goal: taps })}
                  />
                  <span className="font-display text-3xl leading-tight tabular-nums">{taps}</span>
                  <span className="text-sm">번</span>
                </label>
              ))}
            </fieldset>
            <button
              disabled={online === 0}
              onClick={() => send({ t: 'start' })}
              className="h-18 min-w-56 flex-1 rounded-2xl bg-flag font-display text-3xl text-chalk disabled:opacity-50"
            >
              경기 시작
            </button>
          </div>
        </section>
      </main>
    </>
  )
}

function Race({
  host,
  tick,
  standings,
  send,
}: {
  host: HostState
  tick: Tick
  standings: RefObject<Standing[]>
  send: Send
}) {
  const names = new Map(host.players.map((p) => [p.id, p.name]))
  const done = tick.standings.filter((s) => s[3] !== null).length
  const started = tick.standings.some((s) => s[1] > 0)
  const remain = Math.max(0, Math.ceil((host.limitMs - tick.elapsedMs) / 1000))

  return (
    <main className="relative grid min-h-0 flex-1 grid-cols-[1fr_minmax(280px,20vw)]">
      <div className="min-h-0 min-w-0 overflow-hidden bg-clay">
        <RaceTrack players={host.players} standings={standings} goal={host.goal} />
      </div>
      <aside className="flex min-h-0 flex-col gap-4 bg-ink p-6 text-chalk">
        <p className="font-display text-6xl tabular-nums">{(tick.elapsedMs / 1000).toFixed(1)}</p>
        <p className="text-lg tabular-nums">
          {done} / {tick.standings.length}명 완주
          <br />
          {remain}초 뒤 자동 마감
        </p>
        <ol className="flex min-h-0 flex-1 flex-col gap-1 overflow-hidden">
          {started &&
            tick.standings.slice(0, 10).map(([id, , rank, finishMs]) => (
              <li key={id} className="flex h-11 shrink-0 items-center gap-2 text-xl">
                <span className="w-8 font-display text-2xl text-medal tabular-nums">{rank}</span>
                <Runner id={id} className="size-9 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-semibold">{names.get(id)}</span>
                {finishMs !== null && (
                  <span className="text-base tabular-nums">{seconds(finishMs)}</span>
                )}
              </li>
            ))}
        </ol>
        <button
          disabled={host.phase !== 'racing'}
          onClick={() => send({ t: 'end' })}
          className="h-14 shrink-0 rounded-xl bg-chalk/15 font-display text-xl outline-chalk disabled:opacity-40"
        >
          여기서 마감하기
        </button>
      </aside>
      {host.phase === 'countdown' && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink/55 text-[40vh] text-chalk">
          <Countdown remainMs={host.remainMs} onTick={playTick} />
        </div>
      )}
    </main>
  )
}

// 시상대 배치: 왼쪽부터 2등, 1등, 3등
const PODIUM = [
  { rank: 2, height: 'h-[58%]', color: 'bg-[#d5dce6]' },
  { rank: 1, height: 'h-[74%]', color: 'bg-medal' },
  { rank: 3, height: 'h-[46%]', color: 'bg-[#e0a070]' },
]

function Results({ host, tick, send }: { host: HostState; tick: Tick; send: Send }) {
  const [lottery, setLottery] = useState(false)
  const names = new Map(host.players.map((p) => [p.id, p.name]))
  const record = ([, count, , finishMs]: Standing) =>
    finishMs !== null ? `${seconds(finishMs)}초` : `${count}번`
  const rest = tick.standings.slice(3)
  const entries = tick.standings.map((s) => ({
    id: s[0],
    rank: s[2],
    name: names.get(s[0]) ?? '',
    record: record(s),
  }))
  // 경기마다 뽑은 번호를 따로 기억하도록 경기 기록으로 구분한다
  const drawKey = `dadada-draw-${tick.elapsedMs}-${tick.standings.length}`

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-6 p-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-display text-5xl">경기 결과</h1>
        <div className="flex gap-3">
          <button
            onClick={() => setLottery(true)}
            disabled={entries.length === 0}
            className="h-14 rounded-xl bg-ink px-8 font-display text-2xl text-chalk disabled:opacity-50"
          >
            번호 추첨
          </button>
          <button
            onClick={() => send({ t: 'lobby' })}
            className="h-14 rounded-xl bg-flag px-8 font-display text-2xl text-chalk"
          >
            게임 재시작
          </button>
          <button
            onClick={() => send({ t: 'mode', mode: 'tug' })}
            className="h-14 rounded-xl bg-team1 px-8 font-display text-2xl text-chalk"
          >
            줄다리기로 넘어가기
          </button>
          <button
            onClick={() => send({ t: 'mode', mode: 'relay' })}
            className="h-14 rounded-xl bg-team0 px-8 font-display text-2xl text-chalk"
          >
            이어달리기로 넘어가기
          </button>
        </div>
      </header>
      {lottery && (
        <Lottery entries={entries} storageKey={drawKey} onClose={() => setLottery(false)} />
      )}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-8 lg:grid-cols-[minmax(380px,34vw)_1fr]">
        <section className="flex min-h-80 items-end gap-3" aria-label="시상대">
          {PODIUM.map(({ rank, height, color }) => {
            const winner = tick.standings[rank - 1]
            return (
              <div
                key={rank}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              >
                {winner && (
                  <>
                    <Runner id={winner[0]} className="size-28 shrink-0" />
                    <div
                      className={`flex w-full ${height} min-h-0 flex-col items-center gap-1 rounded-t-2xl px-2 pt-4 ${color}`}
                    >
                      <span className="font-display text-6xl">{rank}</span>
                      <span className="max-w-full text-center font-display text-2xl break-all">
                        {names.get(winner[0])}
                      </span>
                      <span className="text-lg tabular-nums">{record(winner)}</span>
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </section>
        {rest.length > 0 && (
          <div className="min-h-0 overflow-y-auto rounded-3xl bg-chalk p-6">
            <ol start={4} className="columns-[200px] gap-8 text-lg">
              {rest.map((s) => (
                <li key={s[0]} className="flex break-inside-avoid items-baseline gap-2 py-0.5">
                  <span className="w-9 shrink-0 text-right font-display tabular-nums">{s[2]}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{names.get(s[0])}</span>
                  <span className="text-base tabular-nums">{record(s)}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </main>
  )
}
