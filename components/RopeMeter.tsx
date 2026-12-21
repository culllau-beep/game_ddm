import { TEAMS } from '@/lib/protocol'

/** 휴대폰에 보이는 작은 줄. pos가 -1이면 왼쪽 팀, 1이면 오른쪽 팀 끝까지 당긴 것 */
export function RopeMeter({ pos }: { pos: number }) {
  return (
    <div className="w-full">
      <div className="relative h-8 overflow-hidden rounded-full">
        <div className="absolute inset-y-0 left-0 w-1/2 bg-team0-soft" />
        <div className="absolute inset-y-0 right-0 w-1/2 bg-team1-soft" />
        <div className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-ink/50" />
        <div
          className="absolute inset-y-0 w-3 -translate-x-1/2 rounded-full bg-medal ring-2 ring-ink transition-[left] duration-150"
          style={{ left: `${50 + pos * 47}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between font-display text-lg">
        <span>{TEAMS[0]}</span>
        <span>{TEAMS[1]}</span>
      </div>
    </div>
  )
}
