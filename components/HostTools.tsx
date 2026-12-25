'use client'

import { useEffect, useRef, useState } from 'react'
import { CHARADES } from '@/lib/charades'
import { TEAMS } from '@/lib/protocol'

/** 관리자 화면에서만 쓰는 진행 도구. 휴대폰과 서버는 건드리지 않는다 */
export type Tool = 'pedometer' | 'score' | 'charades1' | 'charades2' | 'timer'

export const TOOLS: { tool: Tool; label: string }[] = [
  { tool: 'pedometer', label: '만보기' },
  { tool: 'score', label: '점수판' },
  { tool: 'charades1', label: '몸으로 말해요 1' },
  { tool: 'charades2', label: '몸으로 말해요 2' },
  { tool: 'timer', label: '타이머' },
]

export function HostTool({ tool }: { tool: Tool }) {
  if (tool === 'pedometer') return <Pedometer />
  if (tool === 'timer') return <Stopwatch />
  if (tool === 'score') return <Scoreboard />
  return <Charades key={tool} round={tool === 'charades1' ? 0 : 1} />
}

/* ───────────── 만보기 ───────────── */

const STEPS_KEY = 'dadada-steps'
const ROWS = 5
const TEAM_BG = ['bg-team0', 'bg-team1']
const TEAM_TEXT = ['text-team0', 'text-team1']

const emptySteps = () => [Array<string>(ROWS).fill(''), Array<string>(ROWS).fill('')]
const sum = (values: string[]) => values.reduce((total, v) => total + (Number(v) || 0), 0)

/** 교구별로 다섯 칸에 걸음 수를 적으면 아래에 합계가 나온다. 빈칸은 0으로 친다 */
function Pedometer() {
  const [steps, setSteps] = useState<string[][]>(emptySteps)
  const loaded = useRef(false)

  // 새로고침해도 적어 둔 숫자가 남도록 브라우저에 저장한다
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STEPS_KEY) ?? 'null')
      if (Array.isArray(saved) && saved.length === 2) setSteps(saved)
    } catch {}
    loaded.current = true
  }, [])
  useEffect(() => {
    if (loaded.current) localStorage.setItem(STEPS_KEY, JSON.stringify(steps))
  }, [steps])

  const change = (team: number, row: number, value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 7)
    setSteps((before) => before.map((list, t) => (t === team ? list.map((v, r) => (r === row ? digits : v)) : list)))
  }

  const clear = () => {
    if (confirm('적어 둔 걸음 수를 모두 지울까요?')) setSteps(emptySteps())
  }

  const totals = steps.map(sum)
  const leader = totals[0] === totals[1] ? null : totals[0] > totals[1] ? 0 : 1

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-6 p-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-display text-5xl">만보기</h1>
        <button onClick={clear} className="h-12 rounded-xl bg-chalk/60 px-5 font-display text-2xl hover:bg-chalk">
          모두 지우기
        </button>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-8">
        {steps.map((list, team) => (
          <section key={team} className="flex min-h-0 flex-col overflow-hidden rounded-3xl bg-chalk/50">
            <h2 className={`px-6 py-3 font-display text-4xl text-chalk ${TEAM_BG[team]}`}>{TEAMS[team]}</h2>
            <ol className="flex flex-1 flex-col justify-around gap-2 px-6 py-4">
              {list.map((value, row) => (
                <li key={row} className="flex items-center gap-4">
                  <label htmlFor={`steps-${team}-${row}`} className="w-16 shrink-0 font-display text-3xl">
                    {row + 1}번
                  </label>
                  <input
                    id={`steps-${team}-${row}`}
                    value={value}
                    onChange={(e) => change(team, row, e.target.value)}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="0"
                    className="h-16 min-w-0 flex-1 rounded-xl bg-chalk px-5 text-right font-display text-4xl tabular-nums placeholder:text-ink/25"
                  />
                  <span className="shrink-0 text-2xl font-semibold">걸음</span>
                </li>
              ))}
            </ol>
            <p
              className={`flex items-baseline justify-between border-t-4 border-ink/10 px-6 py-5 font-display ${
                leader === team ? 'bg-medal' : ''
              }`}
            >
              <span className="text-4xl">
                총합{leader === team && <span className="ml-3 text-3xl">👑</span>}
              </span>
              <span className={`text-6xl tabular-nums ${TEAM_TEXT[team]}`} aria-live="polite">
                {totals[team].toLocaleString('ko-KR')}
              </span>
            </p>
          </section>
        ))}
      </div>
    </main>
  )
}

/* ───────────── 점수판 ───────────── */

const SCORE_KEY = 'dadada-points'
// 기본 게임 이름. 실제 진행 순서에 맞게 칸에서 고칠 수 있다
const GAME_NAMES = ['0/X 퀴즈', '달리기', '줄다리기', '이어달리기', '만보기', '몸으로 말해요 1', '몸으로 말해요 2']
// points[게임][교구]: 그 판에서 교구가 얻은 점수. 빈칸은 0으로 친다
type Score = { names: string[]; points: string[][] }

const emptyScore = (): Score => ({ names: [...GAME_NAMES], points: GAME_NAMES.map(() => ['', '']) })

/** 7판마다 교구별 점수를 적으면 위에 총점이 나온다. 판마다 점수를 다르게 걸 수 있다 */
function Scoreboard() {
  const [score, setScore] = useState<Score>(emptyScore)
  const loaded = useRef(false)

  // 새로고침해도 적어 둔 점수가 남도록 브라우저에 저장한다
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SCORE_KEY) ?? 'null')
      if (saved?.names?.length === GAME_NAMES.length && saved?.points?.length === GAME_NAMES.length) setScore(saved)
    } catch {}
    loaded.current = true
  }, [])
  useEffect(() => {
    if (loaded.current) localStorage.setItem(SCORE_KEY, JSON.stringify(score))
  }, [score])

  const change = (game: number, team: number, value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 5)
    setScore((s) => ({
      ...s,
      points: s.points.map((row, g) => (g === game ? row.map((v, t) => (t === team ? digits : v)) : row)),
    }))
  }
  const rename = (game: number, name: string) =>
    setScore((s) => ({ ...s, names: s.names.map((n, i) => (i === game ? name : n)) }))
  const clear = () => {
    if (confirm('점수판의 점수를 모두 지울까요?')) setScore((s) => ({ ...s, points: s.points.map(() => ['', '']) }))
  }

  const totals = [0, 1].map((team) => score.points.reduce((total, row) => total + (Number(row[team]) || 0), 0))
  const played = score.points.filter((row) => row[0] !== '' || row[1] !== '').length
  const leader = totals[0] === totals[1] ? null : totals[0] > totals[1] ? 0 : 1
  const finished = played === GAME_NAMES.length

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 px-8 py-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-display text-5xl">
          점수판 <span className="text-3xl tabular-nums text-ink/70">{played} / {GAME_NAMES.length}판</span>
        </h1>
        <button onClick={clear} className="h-12 rounded-xl bg-chalk/60 px-5 font-display text-2xl hover:bg-chalk">
          모두 지우기
        </button>
      </header>

      <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-6">
        {[0, 1].map((team) => (
          <p
            key={team}
            style={{ order: team === 0 ? 0 : 2 }}
            className={`flex items-center justify-between rounded-3xl px-8 py-3 font-display text-chalk ${TEAM_BG[team]} ${
              leader === team ? 'ring-8 ring-medal' : ''
            }`}
          >
            <span className="text-5xl">
              {TEAMS[team]}
              {leader === team && <span className="ml-3">{finished ? '🏆' : '👑'}</span>}
            </span>
            <span className="text-6xl tabular-nums" aria-live="polite">
              {totals[team].toLocaleString('ko-KR')}점
            </span>
          </p>
        ))}
        <span className="order-1 font-display text-5xl">:</span>
      </div>

      <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        <li className="flex shrink-0 items-center gap-4 px-5 font-display text-2xl" aria-hidden>
          <span className="flex-1" />
          <span className={`w-44 text-center ${TEAM_TEXT[0]}`}>{TEAMS[0]}</span>
          <span className={`w-44 text-center ${TEAM_TEXT[1]}`}>{TEAMS[1]}</span>
        </li>
        {score.names.map((name, game) => (
          <li key={game} className="flex max-h-28 flex-1 items-center gap-4 rounded-2xl bg-chalk/40 px-5 py-1">
            <span className="w-24 shrink-0 font-display text-3xl">게임 {game + 1}</span>
            <input
              value={name}
              onChange={(e) => rename(game, e.target.value)}
              aria-label={`게임 ${game + 1} 이름`}
              className="h-12 min-w-0 flex-1 rounded-xl bg-transparent px-3 font-display text-3xl hover:bg-chalk/50 focus:bg-chalk"
            />
            {[0, 1].map((team) => (
              <input
                key={team}
                value={score.points[game][team]}
                onChange={(e) => change(game, team, e.target.value)}
                aria-label={`게임 ${game + 1} ${TEAMS[team]} 점수`}
                inputMode="numeric"
                autoComplete="off"
                placeholder="-"
                className={`h-12 w-44 shrink-0 rounded-xl bg-chalk px-4 text-center font-display text-3xl tabular-nums placeholder:text-ink/25 ${TEAM_TEXT[team]}`}
              />
            ))}
          </li>
        ))}
      </ol>
    </main>
  )
}

/* ───────────── 몸으로 말해요 ───────────── */

/**
 * PPT 순서 그대로: 라운드 표지 → (빈 화면 → 제시어) × 5 → 끝.
 * 빈 화면에서 다음을 누르면 제시어가 나온다. 발표용 리모컨(→, PageDown)과 스페이스로도 넘긴다
 */
function Charades({ round }: { round: number }) {
  const { title, subtitle, words } = CHARADES[round]
  const last = words.length * 2 + 1
  const [step, setStep] = useState(0)

  const next = () => setStep((s) => Math.min(s + 1, last))
  const prev = () => setStep((s) => Math.max(s - 1, 0))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      // 버튼에 초점이 있을 때 스페이스·엔터는 버튼이 받으므로 두 번 넘어가지 않게 한다
      if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return
      if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) {
        e.preventDefault()
        setStep((s) => Math.min(s + 1, last))
      }
      if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) {
        e.preventDefault()
        setStep((s) => Math.max(s - 1, 0))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [last])

  const question = step >= 1 && step < last ? Math.floor((step - 1) / 2) : null
  const shown = question !== null && step % 2 === 0

  const nextLabel =
    step === 0 ? '시작' : step === last ? null : shown ? (question === words.length - 1 ? '끝내기' : '다음 문제') : '제시어 보기'

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-6 p-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-display text-4xl">
          몸으로 말해요 <span className="text-flag">{title}</span>
          <span className="ml-4 text-2xl text-ink/70">{subtitle}</span>
        </h1>
        <ol className="flex gap-2" aria-label="문제 순서">
          {words.map((_, i) => (
            <li key={i}>
              <button
                onClick={() => setStep(i * 2 + 1)}
                aria-current={question === i ? 'step' : undefined}
                className={`size-12 rounded-full font-display text-2xl ${
                  question === i ? 'bg-ink text-chalk' : question !== null && i < question ? 'bg-chalk/80' : 'bg-chalk/40'
                }`}
              >
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
      </header>

      <section
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-[2.5rem] bg-chalk p-10 text-center shadow-[0_10px_0_rgb(28_39_66/0.15)]"
      >
        {step === 0 && (
          <>
            <p className="font-display text-[10rem] leading-none text-team1">{title}</p>
            <p className="mt-8 font-display text-6xl">{subtitle}</p>
          </>
        )}
        {question !== null && !shown && (
          <>
            <p className="font-display text-[9rem] leading-none text-ink/80">{question + 1}번 문제</p>
            <p className="mt-8 text-3xl font-semibold text-ink/60">준비되면 제시어를 보여 주세요</p>
          </>
        )}
        {question !== null && shown && (
          <p key={step} className="animate-pop font-display text-[7.5rem] leading-tight whitespace-pre-line">
            {words[question]}
          </p>
        )}
        {step === last && (
          <>
            <p className="font-display text-[9rem] leading-none text-team0">끝!</p>
            <p className="mt-8 font-display text-5xl">{title} 수고했어요</p>
          </>
        )}
      </section>

      <div className="flex items-center justify-between gap-4">
        <button
          onClick={prev}
          disabled={step === 0}
          className="h-16 rounded-2xl bg-chalk/60 px-8 font-display text-3xl hover:bg-chalk disabled:opacity-40"
        >
          ← 이전
        </button>
        {step === last ? (
          <button onClick={() => setStep(0)} className="h-16 rounded-2xl bg-ink px-10 font-display text-3xl text-chalk">
            처음으로
          </button>
        ) : (
          <button onClick={next} className="h-16 rounded-2xl bg-flag px-10 font-display text-3xl text-chalk">
            {nextLabel} →
          </button>
        )}
      </div>
    </main>
  )
}

/* ───────────── 타이머 ───────────── */

const clock = (ms: number) => {
  const total = Math.floor(ms / 100)
  const minutes = Math.floor(total / 600)
  const secs = Math.floor((total % 600) / 10)
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${total % 10}`
}

/** 시작을 누르면 시간이 가고, 종료를 누르면 멈춘다. 다시 시작하면 이어서 간다 */
function Stopwatch() {
  const [elapsed, setElapsed] = useState(0)
  const [running, setRunning] = useState(false)
  const base = useRef(0)
  const startedAt = useRef(0)

  useEffect(() => {
    if (!running) return
    let frame = 0
    const loop = () => {
      setElapsed(base.current + performance.now() - startedAt.current)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [running])

  const start = () => {
    if (running) return
    startedAt.current = performance.now()
    setRunning(true)
  }
  const stop = () => {
    if (!running) return
    base.current += performance.now() - startedAt.current
    setElapsed(base.current)
    setRunning(false)
  }
  const reset = () => {
    base.current = 0
    startedAt.current = performance.now()
    setElapsed(0)
  }

  // 스페이스로도 시작과 종료를 번갈아 누를 수 있다
  const toggle = useRef(() => {})
  toggle.current = running ? stop : start
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        toggle.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-12 p-8">
      <h1 className="font-display text-5xl">타이머</h1>
      <p
        role="timer"
        className={`font-display text-[14rem] leading-none tabular-nums ${running ? 'text-ink' : 'text-ink/70'}`}
      >
        {clock(elapsed)}
      </p>
      <div className="flex gap-6">
        <button
          onClick={start}
          disabled={running}
          className="h-24 w-56 rounded-3xl bg-ok font-display text-5xl text-chalk disabled:opacity-40"
        >
          시작
        </button>
        <button
          onClick={stop}
          disabled={!running}
          className="h-24 w-56 rounded-3xl bg-flag font-display text-5xl text-chalk disabled:opacity-40"
        >
          종료
        </button>
        <button
          onClick={reset}
          disabled={elapsed === 0}
          className="h-24 w-56 rounded-3xl bg-chalk font-display text-5xl disabled:opacity-40"
        >
          초기화
        </button>
      </div>
    </main>
  )
}
