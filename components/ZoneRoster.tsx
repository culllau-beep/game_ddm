'use client'

import { RELAY_LEGS, TEAMS, zoneName } from '@/lib/protocol'
import type { ClientMessage, RosterEntry } from '@/lib/protocol'

const TEAM_BG = ['bg-team0', 'bg-team1']

/** 교구별·구역별 참가자 명단. 이름을 누르면 내보낼 수 있다. 인원은 접속 중인 사람만 센다 */
export function ZoneRoster({
  players,
  send,
  emptyText = '아직 없어요',
}: {
  players: RosterEntry[]
  send: (message: ClientMessage) => void
  // 아무도 없는 구역에 보여 줄 말
  emptyText?: string
}) {
  const kick = (p: RosterEntry) => {
    if (confirm(`${p.name} 님을 내보낼까요?`)) send({ t: 'kick', id: p.id })
  }
  const undecided = players.filter((p) => p.team === null || p.leg === null)

  const chip = (p: RosterEntry) => (
    <li key={p.id}>
      <button
        onClick={() => kick(p)}
        title={p.online ? '눌러서 내보내기' : '연결이 끊긴 참가자. 눌러서 내보내기'}
        className={`h-8 rounded-full px-3 text-base font-semibold ${
          p.online ? 'bg-chalk' : 'bg-chalk/40 line-through opacity-70'
        }`}
      >
        {p.name}
      </button>
    </li>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
        {([0, 1] as const).map((team) => (
          <section key={team} className="flex min-h-0 flex-col overflow-hidden rounded-3xl bg-chalk/40">
            <h3
              className={`flex items-baseline justify-between px-5 py-2 font-display text-3xl text-chalk ${TEAM_BG[team]}`}
            >
              {TEAMS[team]}
              <span className="tabular-nums">
                {players.filter((p) => p.online && p.team === team && p.leg !== null).length}명
              </span>
            </h3>
            <ol className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2">
              {Array.from({ length: RELAY_LEGS }, (_, leg) => {
                const members = players.filter((p) => p.team === team && p.leg === leg)
                const online = members.filter((p) => p.online).length
                return (
                  <li key={leg} className="flex items-start gap-2 rounded-2xl bg-chalk/60 p-1.5">
                    <span
                      className={`flex h-8 w-20 shrink-0 items-center justify-center rounded-xl font-display text-xl ${
                        online > 0 ? `${TEAM_BG[team]} text-chalk` : 'bg-ink/15'
                      }`}
                    >
                      {zoneName(team, leg)}
                    </span>
                    <span className="w-11 shrink-0 pt-1 text-right font-display text-xl tabular-nums">
                      {online}명
                    </span>
                    <ul className="flex min-w-0 flex-1 flex-wrap gap-1">
                      {members.length === 0 && <li className="pt-1 text-base">{emptyText}</li>}
                      {members.map(chip)}
                    </ul>
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </div>
      {undecided.length > 0 && (
        <div className="flex items-start gap-2 rounded-2xl bg-chalk/40 p-2">
          <span className="shrink-0 pt-1 font-display text-xl">구역 안 고름 {undecided.length}명</span>
          <ul className="flex min-w-0 flex-1 flex-wrap gap-1">{undecided.map(chip)}</ul>
        </div>
      )}
    </div>
  )
}
