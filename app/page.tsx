'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Countdown } from '@/components/Countdown'
import { QuizPlayer } from '@/components/QuizPlayer'
import { RelayPlayer } from '@/components/RelayPlayer'
import { Runner } from '@/components/Runner'
import { TugPlayer } from '@/components/TugPlayer'
import { ZoneChange, ZonePicker, parseZone } from '@/components/ZonePicker'
import { NAME_MAX, TEAMS, zoneName } from '@/lib/protocol'
import type { PlayerMessage, RelayStatus, Team, TugStatus } from '@/lib/protocol'
import { useSocket } from '@/lib/useSocket'

const TOKEN_KEY = 'dadada-token'
const NAME_KEY = 'dadada-name'
const ZONE_KEY = 'dadada-zone'
const FLUSH_MS = 100

type StateMessage = Extract<PlayerMessage, { t: 'state' }>
type MeMessage = Extract<PlayerMessage, { t: 'me' }>
type QuizMessage = Extract<PlayerMessage, { t: 'quiz' }>

export default function PlayerPage() {
  const [me, setMe] = useState<{ id: number; name: string } | null>(null)
  const [askName, setAskName] = useState(false)
  const [reason, setReason] = useState('')
  const [state, setState] = useState<StateMessage | null>(null)
  const [mine, setMine] = useState<MeMessage | null>(null)
  const [tug, setTug] = useState<TugStatus | null>(null)
  const [relay, setRelay] = useState<RelayStatus | null>(null)
  const [quiz, setQuiz] = useState<QuizMessage | null>(null)
  const [tapped, setTapped] = useState(0)
  const tappedRef = useRef(0)
  const pending = useRef(0)

  const { online, send } = useSocket<PlayerMessage>({
    onOpen: (sendNow) => {
      const token = localStorage.getItem(TOKEN_KEY)
      if (token) sendNow({ t: 'resume', token })
      else setAskName(true)
    },
    onMessage: (message) => {
      switch (message.t) {
        case 'joined':
          // 서버도 이 연결의 터치 수를 0부터 새로 센다
          tappedRef.current = 0
          pending.current = 0
          setTapped(0)
          localStorage.setItem(TOKEN_KEY, message.token)
          setMe({ id: message.id, name: message.name })
          setAskName(false)
          setReason('')
          break
        case 'needName':
          localStorage.removeItem(TOKEN_KEY)
          setMe(null)
          setAskName(true)
          setReason(message.reason ?? '')
          break
        case 'state':
          setState(message)
          break
        case 'me':
          setMine(message)
          break
        case 'tug':
          setTug(message)
          break
        case 'relay':
          setRelay(message)
          break
        case 'quiz':
          setQuiz(message)
          break
      }
    },
  })

  // 줄다리기와 이어달리기에는 개인 결승선이 없다
  const goal = state && state.mode !== 'race' ? Infinity : (state?.goal ?? 1)
  // 서버가 센 수에 아직 전달 중인 터치를 더해 두드리는 즉시 올라가게 보여 준다
  const inFlight = Math.max(0, tapped - (mine?.received ?? 0))
  const count = Math.min(goal, (mine?.count ?? 0) + inFlight)
  const finished = mine?.finishMs ?? null
  const canTap = online && state?.phase === 'racing' && state.racing && finished === null

  const flush = useCallback(() => {
    if (pending.current > 0 && send({ t: 'tap', n: pending.current })) pending.current = 0
  }, [send])

  const tap = useCallback(() => {
    if (!canTap) return
    tappedRef.current++
    pending.current++
    setTapped(tappedRef.current)
    // 결승선을 넘는 터치는 모으지 않고 바로 보내 도착 시각을 정확히 남긴다
    if (count + 1 >= goal) flush()
  }, [canTap, count, goal, flush])

  useEffect(() => {
    if (!canTap) return
    const timer = setInterval(flush, FLUSH_MS)
    return () => clearInterval(timer)
  }, [canTap, flush])

  // 컴퓨터로 참가한 사람은 스페이스바로 달린다
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !event.repeat) tap()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tap])

  useWakeLock(me !== null)

  // 구역을 바꾸면 다음 입장 때도 그 구역이 미리 골라져 있게 저장한다
  const changeZone = (team: Team, leg: number) => {
    localStorage.setItem(ZONE_KEY, `${team}-${leg}`)
    send({ t: 'zone', team, leg })
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    const zone = parseZone(form.get('zone'))
    if (!name) return setReason('이름을 입력해 주세요.')
    if (!zone) return setReason('우리 구역을 골라 주세요.')
    localStorage.setItem(NAME_KEY, name)
    localStorage.setItem(ZONE_KEY, `${zone.team}-${zone.leg}`)
    send({ t: 'join', name, team: zone.team, leg: zone.leg })
  }

  if (!me || !state) {
    return (
      <main className="flex min-h-dvh flex-col">
        <div className="bunting" aria-hidden />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 pb-16">
          <Runner id={4} steps={1} moving className="size-32 self-center" />
          <h1 className="text-center font-display text-5xl">동대문 운동회</h1>
          {askName ? (
            <form onSubmit={submit} className="flex flex-col gap-3">
              <label htmlFor="name" className="text-center text-lg font-semibold">
                이름을 써 주세요
              </label>
              <input
                id="name"
                name="name"
                maxLength={NAME_MAX}
                autoComplete="off"
                enterKeyHint="go"
                defaultValue={localStorage.getItem(NAME_KEY) ?? ''}
                className="h-16 w-full rounded-2xl bg-chalk px-5 text-center font-display text-3xl"
              />
              <fieldset className="mt-2 flex flex-col gap-2">
                <legend className="mb-2 w-full text-center text-lg font-semibold">
                  우리 구역을 골라 주세요
                </legend>
                <ZonePicker defaultValue={localStorage.getItem(ZONE_KEY)} />
              </fieldset>
              <p role="alert" className="min-h-6 text-center font-semibold text-flag-dark">
                {reason}
              </p>
              <button
                disabled={!online}
                className="h-16 rounded-2xl bg-flag font-display text-2xl text-chalk active:scale-[0.98] disabled:opacity-60"
              >
                {online ? '입장하기' : '연결하는 중'}
              </button>
            </form>
          ) : (
            <p className="text-center text-lg font-semibold">연결하는 중</p>
          )}
        </div>
      </main>
    )
  }

  if (state.mode === 'quiz') {
    return (
      <QuizPlayer
        me={me}
        state={state}
        quiz={quiz}
        online={online}
        onAnswer={(index, choices) => send({ t: 'answer', index, choices })}
        onZone={changeZone}
      />
    )
  }

  if (state.mode === 'tug') {
    return (
      <TugPlayer
        me={me}
        state={state}
        tug={tug}
        count={count}
        online={online}
        onTap={tap}
        onTeam={(team) => send({ t: 'team', team })}
        onZone={changeZone}
      />
    )
  }

  if (state.mode === 'relay') {
    return (
      <RelayPlayer
        me={me}
        state={state}
        relay={relay}
        count={count}
        online={online}
        onTap={tap}
        onZone={changeZone}
      />
    )
  }

  const running = state.phase === 'racing' && state.racing && finished === null
  const hasRank = mine !== null && mine.rank > 0
  const showResult = hasRank && state.racing && (state.phase === 'results' || state.phase === 'racing')

  return (
    <main
      onPointerDown={tap}
      onContextMenu={(event) => event.preventDefault()}
      className={`fixed inset-0 flex touch-none flex-col items-center overflow-hidden select-none ${
        running ? 'bg-clay text-chalk' : 'bg-sky'
      }`}
      style={{ WebkitTouchCallout: 'none' }}
    >
      {!online && (
        <p role="status" className="absolute inset-x-0 top-0 z-10 bg-ink py-2 text-center text-chalk">
          연결이 끊겼어요. 다시 연결하는 중
        </p>
      )}

      {running ? (
        <>
          <div className="w-full px-6 pt-12 pb-6">
            <div className="flex items-end justify-between font-display">
              <span className="text-2xl">{me.name}</span>
              <span className="text-4xl tabular-nums">{hasRank && count > 0 && `${mine.rank}등`}</span>
            </div>
            <div className="mt-3 h-5 overflow-hidden rounded-full bg-clay-dark">
              <div
                className="h-full origin-left bg-medal"
                style={{ transform: `scaleX(${count / goal})` }}
              />
            </div>
          </div>
          <div
            className="running-ground flex w-full flex-1 flex-col items-center justify-center gap-2 pb-16"
            style={{ backgroundPositionX: -count * 42 }}
          >
            <Runner id={me.id} steps={count} moving={count > 0} className="size-56" />
            <p className="font-display text-8xl leading-none tabular-nums">{goal - count}</p>
            <p className="font-display text-3xl">{count === 0 ? '막 두드리세요!' : '번 남았어요'}</p>
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
          <Runner id={me.id} className="size-40" />
          <p className="font-display text-4xl">{me.name}</p>
          {state.team !== null && (
            <p
              className={`rounded-full px-5 py-1 font-display text-2xl text-chalk ${
                state.team === 0 ? 'bg-team0' : 'bg-team1'
              }`}
            >
              {TEAMS[state.team]}
              {state.leg !== null && ` · ${zoneName(state.team, state.leg)}`}
            </p>
          )}
          {state.phase === 'lobby' && (
            <>
              <p className="text-xl font-semibold">입장했어요. 곧 시작하니 화면을 켜 두세요.</p>
              <ZoneChange team={state.team} leg={state.leg} onZone={changeZone} />
            </>
          )}
          {state.phase === 'countdown' && (
            <div className="text-[10rem]">
              <Countdown remainMs={state.remainMs} />
            </div>
          )}
          {state.phase === 'racing' && !state.racing && (
            <p className="text-xl font-semibold">
              지금은 경기 중이에요. 다음 경기부터 달릴 수 있어요.
            </p>
          )}
          {showResult && (
            <>
              <p className="animate-pop font-display text-8xl leading-none tabular-nums">
                {mine.rank}등
              </p>
              <p className="text-xl font-semibold tabular-nums">
                {finished !== null
                  ? `${mine.total}명 중, 기록 ${(finished / 1000).toFixed(2)}초`
                  : `${mine.total}명 중, ${goal - mine.count}번 남기고 끝났어요`}
              </p>
            </>
          )}
          {state.phase === 'results' && !state.racing && (
            <p className="text-xl font-semibold">경기가 끝났어요. 다음 경기를 기다려 주세요.</p>
          )}
        </div>
      )}
    </main>
  )
}

/** 기다리는 동안 휴대폰 화면이 꺼지지 않게 한다. https 주소에서만 동작한다 */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let stopped = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (stopped) void lock.release()
      } catch {
        // 절전 모드 등으로 거절되면 그냥 넘어간다
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}
