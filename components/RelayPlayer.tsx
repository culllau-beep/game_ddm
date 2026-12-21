'use client'

import { useEffect, useRef, useState } from 'react'
import { Countdown } from '@/components/Countdown'
import { Runner } from '@/components/Runner'
import { ZonePicker } from '@/components/ZonePicker'
import { RELAY_LEGS, TEAMS, zoneName } from '@/lib/protocol'
import type { PlayerMessage, RelayStatus, Team } from '@/lib/protocol'

type StateMessage = Extract<PlayerMessage, { t: 'state' }>

const TEAM_BG = ['bg-team0', 'bg-team1']
const TEAM_SOFT = ['bg-team0-soft', 'bg-team1-soft']
const TEAM_BODY = ['#f2737f', '#6fa6ec']
// 앞 구역이 이만큼 가면 다음 구역 휴대폰에 "곧 우리 차례"를 띄운다
const SOON = 0.8

/** 안드로이드에서만 진동한다. 아이폰 웹은 진동을 지원하지 않는다 */
const vibrate = (pattern: number | number[]) => navigator.vibrate?.(pattern)

/** 우리 교구가 다섯 구간 중 어디까지 왔는지 보여 주는 막대 */
function LegMeter({
  team,
  relay,
  myLeg,
  fill = 'bg-medal',
}: {
  team: Team
  relay: RelayStatus | null
  myLeg: number | null
  // 바탕색과 겹치지 않는 채움 색
  fill?: string
}) {
  const leg = relay?.leg[team] ?? 0
  const share = relay && relay.length[team] > 0 ? relay.progress[team] / relay.length[team] : 0
  return (
    <div className="grid w-full grid-cols-5 gap-1">
      {Array.from({ length: RELAY_LEGS }, (_, i) => {
        const done = i < leg ? 1 : i === leg ? share : 0
        const runner = relay?.runners[team][i] ?? i
        return (
          <div key={i} className="flex flex-col items-center gap-1">
            <div className={`relative h-5 w-full overflow-hidden rounded-full ${TEAM_SOFT[team]}`}>
              <div
                className={`h-full origin-left transition-transform duration-150 ${fill}`}
                style={{ transform: `scaleX(${done})` }}
              />
            </div>
            <span
              className={`font-display text-base ${runner === myLeg ? 'underline underline-offset-4' : ''}`}
            >
              {zoneName(team, runner).replace('구역', '')}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/** 휴대폰 이어달리기 화면: 구역 고르기, 차례 기다리기, 달리기, 결과 */
export function RelayPlayer({
  me,
  state,
  relay,
  count,
  online,
  onTap,
  onZone,
}: {
  me: { id: number; name: string }
  state: StateMessage
  relay: RelayStatus | null
  count: number
  online: boolean
  onTap: () => void
  onZone: (team: Team, leg: number) => void
}) {
  const [changing, setChanging] = useState(false)
  const { team, leg: myLeg } = state
  const racing = state.phase === 'racing' && state.racing && team !== null && myLeg !== null

  const leg = team === null ? 0 : (relay?.leg[team] ?? 0)
  const runners = team === null ? [] : (relay?.runners[team] ?? [])
  const runner = runners[leg]
  const share =
    team !== null && relay && relay.length[team] > 0 ? relay.progress[team] / relay.length[team] : 0
  const myLegs = runners.flatMap((zone, i) => (zone === myLeg ? [i] : []))

  const myTurn = racing && leg < RELAY_LEGS && (runner === myLeg || relay!.stalled[team!])
  const soon =
    racing &&
    !myTurn &&
    leg + 1 < RELAY_LEGS &&
    runners[leg + 1] === myLeg &&
    runners[leg + 1] !== runner &&
    share >= SOON
  const done = racing && myLegs.length > 0 && Math.max(...myLegs) < leg

  // 차례가 다가오거나 시작되는 순간에 진동으로 알려 준다
  const before = useRef({ soon: false, myTurn: false })
  useEffect(() => {
    if (soon && !before.current.soon) vibrate(300)
    if (myTurn && !before.current.myTurn) vibrate([150, 80, 150, 80, 300])
    before.current = { soon, myTurn }
  }, [soon, myTurn])

  const picking =
    (state.phase === 'lobby' || state.phase === 'results') && (myLeg === null || changing)

  return (
    <main
      onPointerDown={myTurn ? onTap : undefined}
      onContextMenu={(event) => event.preventDefault()}
      className={`fixed inset-0 flex touch-none flex-col items-center overflow-hidden select-none ${
        myTurn ? `${TEAM_BG[team!]} text-chalk` : soon ? 'bg-medal' : 'bg-sky'
      }`}
      style={{ WebkitTouchCallout: 'none' }}
    >
      {!online && (
        <p role="status" className="absolute inset-x-0 top-0 z-10 bg-ink py-2 text-center text-chalk">
          연결이 끊겼어요. 다시 연결하는 중
        </p>
      )}

      {myTurn ? (
        <>
          <div className="w-full px-6 pt-12">
            <p className="mb-3 font-display text-3xl">
              {zoneName(team!, myLeg!)} 달리는 중
              {runner !== myLeg && ' (교구 전체 출동)'}
            </p>
            <LegMeter team={team!} relay={relay} myLeg={myLeg} />
          </div>
          <div className="flex w-full flex-1 flex-col items-center justify-center gap-2 pb-16 text-center">
            <p className="font-display text-5xl">지금 달려요!</p>
            <Runner
              id={me.id}
              steps={count}
              moving={count > 0}
              color={TEAM_BODY[team!]}
              className="size-44"
            />
            <p className="font-display text-8xl leading-none tabular-nums">
              {Math.max(0, relay!.length[team!] - relay!.progress[team!])}
            </p>
            <p className="font-display text-2xl">바통까지 남은 거리</p>
            <p className="mt-2 font-display text-3xl">화면을 막 두드리세요!</p>
          </div>
        </>
      ) : (
        <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
          <Runner
            id={me.id}
            color={team === null ? undefined : TEAM_BODY[team]}
            className="size-32"
          />
          <p className="font-display text-4xl">{me.name}</p>

          {picking && (
            <div className="flex w-full flex-col gap-3">
              <p className="text-xl font-semibold">우리 구역을 골라 주세요</p>
              <ZonePicker
                defaultValue={team !== null && myLeg !== null ? `${team}-${myLeg}` : null}
                onPick={(t, l) => {
                  onZone(t, l)
                  setChanging(false)
                }}
              />
            </div>
          )}

          {!picking && team !== null && myLeg !== null && state.phase === 'lobby' && (
            <>
              <p className={`rounded-full px-8 py-3 font-display text-4xl text-chalk ${TEAM_BG[team]}`}>
                {TEAMS[team]} · {zoneName(team, myLeg)}
              </p>
              <p className="text-xl font-semibold">
                이어달리기를 곧 시작해요. 우리 구역 차례가 오면 휴대폰이 알려 줘요.
              </p>
              <button onClick={() => setChanging(true)} className="text-lg underline underline-offset-4">
                구역 바꾸기
              </button>
            </>
          )}

          {state.phase === 'countdown' && state.racing && team !== null && myLeg !== null && (
            <>
              <p className={`rounded-full px-8 py-3 font-display text-3xl text-chalk ${TEAM_BG[team]}`}>
                {zoneName(team, myLeg)}, 준비!
              </p>
              <div className="text-[8rem] leading-none">
                <Countdown remainMs={state.remainMs} />
              </div>
              <p className="text-xl font-semibold">
                {runners[0] === myLeg
                  ? '우리 구역이 첫 번째 주자예요!'
                  : '앞 구역이 달리는 동안 응원하며 기다려요.'}
              </p>
            </>
          )}

          {racing && !myTurn && (
            <>
              <p className="font-display text-5xl leading-tight">
                {soon
                  ? '곧 우리 차례! 준비!'
                  : done
                    ? '수고했어요! 응원해 주세요'
                    : myLegs.length === 0
                      ? '이번 판은 다른 구역이 대신 뛰어요'
                      : `${myLegs[0] + 1}번째 주자예요`}
              </p>
              <p className="text-xl font-semibold">
                지금은 {runner === undefined ? '-' : zoneName(team!, runner)}이 달리는 중
              </p>
              <LegMeter
                team={team!}
                relay={relay}
                myLeg={myLeg}
                fill={soon ? 'bg-ink' : 'bg-medal'}
              />
            </>
          )}

          {(state.phase === 'countdown' || state.phase === 'racing') && !state.racing && (
            <p className="text-xl font-semibold">
              {myLeg === null
                ? '지금은 경기 중이에요. 다음 판에서 구역을 골라 함께해요.'
                : '지금은 경기 중이에요. 다음 판부터 함께해요.'}
            </p>
          )}

          {state.phase === 'results' && !picking && relay?.winner != null && (
            <>
              <p className="animate-pop font-display text-6xl leading-tight">
                {relay.winner === 'draw'
                  ? '무승부!'
                  : !state.racing || team === null
                    ? `${TEAMS[relay.winner]} 승리!`
                    : relay.winner === team
                      ? '우리 교구 승리!'
                      : '아쉽게 졌어요'}
              </p>
              {state.racing && <p className="text-xl tabular-nums">나는 {count}번 달렸어요</p>}
              <button onClick={() => setChanging(true)} className="text-lg underline underline-offset-4">
                구역 바꾸기
              </button>
            </>
          )}
        </div>
      )}
    </main>
  )
}
