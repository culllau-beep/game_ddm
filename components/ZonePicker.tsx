'use client'

import { RELAY_LEGS, TEAMS, zoneName } from '@/lib/protocol'
import type { Team } from '@/lib/protocol'

const CHECKED = [
  'bg-team0-soft has-checked:bg-team0 has-checked:text-chalk',
  'bg-team1-soft has-checked:bg-team1 has-checked:text-chalk',
]
const TEAM_TEXT = ['text-team0', 'text-team1']

/** "교구-구역" 꼴의 값을 풀어 준다. 잘못된 값이면 null */
export function parseZone(value: unknown): { team: Team; leg: number } | null {
  const match = /^([01])-([0-9])$/.exec(String(value))
  if (!match) return null
  const leg = Number(match[2])
  if (leg >= RELAY_LEGS) return null
  return { team: Number(match[1]) as Team, leg }
}

/** 교구별 구역 버튼. 고르면 교구도 함께 정해진다 */
export function ZonePicker({
  defaultValue,
  onPick,
}: {
  // "교구-구역" 꼴. 예: 1교구 12구역은 "0-1"
  defaultValue?: string | null
  onPick?: (team: Team, leg: number) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      {([0, 1] as const).map((team) => (
        <div key={team} className="flex flex-col gap-1">
          <p className={`text-left font-display text-xl ${TEAM_TEXT[team]}`}>{TEAMS[team]}</p>
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: RELAY_LEGS }, (_, leg) => (
              <label
                key={leg}
                className={`flex h-14 cursor-pointer items-center justify-center rounded-xl border-3 border-transparent font-display text-2xl has-checked:border-ink has-focus-visible:outline-3 ${CHECKED[team]}`}
              >
                <input
                  type="radio"
                  name="zone"
                  value={`${team}-${leg}`}
                  defaultChecked={defaultValue === `${team}-${leg}`}
                  onChange={() => onPick?.(team, leg)}
                  className="sr-only"
                />
                {zoneName(team, leg).replace('구역', '')}
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
