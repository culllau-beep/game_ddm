'use client'

import { useState } from 'react'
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

/** 대기 화면의 "구역 바꾸기". 누르면 구역 버튼이 펼쳐지고, 고르면 바로 바뀐다 */
export function ZoneChange({
  team,
  leg,
  onZone,
}: {
  team: Team | null
  leg: number | null
  onZone: (team: Team, leg: number) => void
}) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="text-lg underline underline-offset-4">
        {leg === null ? '구역 고르기' : '구역 바꾸기'}
      </button>
    )
  }
  return (
    <div className="flex w-full flex-col gap-3">
      <p className="text-xl font-semibold">우리 구역을 골라 주세요</p>
      <ZonePicker
        defaultValue={team !== null && leg !== null ? `${team}-${leg}` : null}
        onPick={(t, l) => {
          onZone(t, l)
          setOpen(false)
        }}
      />
      <button onClick={() => setOpen(false)} className="text-lg underline underline-offset-4">
        취소
      </button>
    </div>
  )
}

/** 대기 화면에 보이는 "1교구 · 12구역" 표시 */
export function ZoneBadge({ team, leg }: { team: Team | null; leg: number | null }) {
  if (team === null) return null
  return (
    <p
      className={`rounded-full px-5 py-1 font-display text-2xl text-chalk ${team === 0 ? 'bg-team0' : 'bg-team1'}`}
    >
      {TEAMS[team]}
      {leg !== null && ` · ${zoneName(team, leg)}`}
    </p>
  )
}
