'use client'

import { Countdown } from '@/components/Countdown'
import { RopeMeter } from '@/components/RopeMeter'
import { Runner } from '@/components/Runner'
import { ZoneChange } from '@/components/ZonePicker'
import { TEAMS, zoneName } from '@/lib/protocol'
import type { PlayerMessage, Team, TugStatus } from '@/lib/protocol'

type StateMessage = Extract<PlayerMessage, { t: 'state' }>

const TEAM_BG = ['bg-team0', 'bg-team1']
const TEAM_BODY = ['#f2737f', '#6fa6ec']

/** 휴대폰 줄다리기 화면: 팀 고르기, 당기기, 결과 */
export function TugPlayer({
  me,
  state,
  tug,
  count,
  online,
  onTap,
  onTeam,
  onZone,
}: {
  me: { id: number; name: string }
  state: StateMessage
  tug: TugStatus | null
  count: number
  online: boolean
  onTap: () => void
  onTeam: (team: Team) => void
  onZone: (team: Team, leg: number) => void
}) {
  const team = state.team
  const pulling = state.phase === 'racing' && state.racing
  const pos = tug?.pos ?? 0
  // 우리 팀 쪽으로 당겨졌으면 양수
  const ours = team === null ? 0 : team === 0 ? -pos : pos

  return (
    <main
      onPointerDown={pulling ? onTap : undefined}
      onContextMenu={(event) => event.preventDefault()}
      className={`fixed inset-0 flex touch-none flex-col items-center overflow-hidden select-none ${
        pulling && team !== null ? `${TEAM_BG[team]} text-chalk` : 'bg-sky'
      }`}
      style={{ WebkitTouchCallout: 'none' }}
    >
      {!online && (
        <p role="status" className="absolute inset-x-0 top-0 z-10 bg-ink py-2 text-center text-chalk">
          연결이 끊겼어요. 다시 연결하는 중
        </p>
      )}

      {pulling && team !== null ? (
        <>
          <div className="w-full px-6 pt-12">
            <p className="mb-3 font-display text-3xl">{TEAMS[team]} 팀</p>
            <RopeMeter pos={pos} />
          </div>
          <div className="flex w-full flex-1 flex-col items-center justify-center gap-2 pb-16 text-center">
            <p className="font-display text-4xl">
              {ours > 0.05 ? '이기고 있어요!' : ours < -0.05 ? '밀려요! 더 빨리!' : '팽팽해요!'}
            </p>
            <Runner
              id={me.id}
              steps={count}
              moving={count > 0}
              color={TEAM_BODY[team]}
              className="size-44"
            />
            <p className="font-display text-8xl leading-none tabular-nums">{count}</p>
            <p className="font-display text-2xl">{count === 0 ? '화면을 막 두드리세요!' : '번 당겼어요'}</p>
          </div>
        </>
      ) : (
        <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
          <Runner
            id={me.id}
            color={team === null ? undefined : TEAM_BODY[team]}
            className="size-36"
          />
          <p className="font-display text-4xl">{me.name}</p>

          {(state.phase === 'lobby' || state.phase === 'results') && team === null && (
            <div className="flex w-full flex-col gap-3">
              <p className="text-xl font-semibold">우리 팀을 골라 주세요</p>
              {([0, 1] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => onTeam(t)}
                  className={`h-20 rounded-2xl font-display text-4xl text-chalk active:scale-[0.98] ${TEAM_BG[t]}`}
                >
                  {TEAMS[t]}
                </button>
              ))}
            </div>
          )}

          {state.phase === 'lobby' && team !== null && (
            <>
              <p className={`rounded-full px-8 py-3 font-display text-4xl text-chalk ${TEAM_BG[team]}`}>
                {TEAMS[team]} 팀{state.leg !== null && ` · ${zoneName(team, state.leg)}`}
              </p>
              <p className="text-xl font-semibold">줄다리기를 곧 시작해요. 화면을 켜 두세요.</p>
              <ZoneChange team={team} leg={state.leg} onZone={onZone} />
            </>
          )}

          {state.phase === 'countdown' && state.racing && team !== null && (
            <>
              <p className={`rounded-full px-8 py-3 font-display text-3xl text-chalk ${TEAM_BG[team]}`}>
                {TEAMS[team]} 팀, 준비!
              </p>
              <div className="text-[9rem]">
                <Countdown remainMs={state.remainMs} />
              </div>
            </>
          )}

          {(state.phase === 'countdown' || state.phase === 'racing') && !state.racing && (
            <p className="text-xl font-semibold">
              지금은 경기 중이에요. 다음 판부터 함께해요.
            </p>
          )}

          {state.phase === 'results' && tug?.winner != null && (
            <>
              <p className="animate-pop font-display text-6xl leading-tight">
                {tug.winner === 'draw'
                  ? '무승부!'
                  : !state.racing || team === null
                    ? `${TEAMS[tug.winner]} 승리!`
                    : tug.winner === team
                      ? '우리 팀 승리!'
                      : '아쉽게 졌어요'}
              </p>
              <p className="text-xl font-semibold tabular-nums">
                {TEAMS[0]} {tug.totals[0].toLocaleString()} : {tug.totals[1].toLocaleString()}{' '}
                {TEAMS[1]}
              </p>
              {state.racing && <p className="text-xl tabular-nums">나는 {count}번 당겼어요</p>}
            </>
          )}
        </div>
      )}
    </main>
  )
}
