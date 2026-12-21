// 서버와 브라우저가 함께 쓰는 메시지 규격

export type Phase = 'lobby' | 'countdown' | 'racing' | 'results'

export const GOALS = [
  { label: '짧게', taps: 100 },
  { label: '보통', taps: 300 },
  { label: '길게', taps: 400 },
  { label: '마라톤', taps: 500 },
] as const

export const NAME_MAX = 10

/** 관리자 화면에 보이는 참가자 정보 */
export interface RosterEntry {
  id: number
  name: string
  online: boolean
  racing: boolean
}

/** [참가자 id, 터치 수, 등수, 완주 기록(ms) 또는 null] */
export type Standing = [id: number, count: number, rank: number, finishMs: number | null]

export type ClientMessage =
  | { t: 'join'; name: string }
  | { t: 'resume'; token: string }
  | { t: 'tap'; n: number }
  | { t: 'auth'; pin: string }
  | { t: 'goal'; goal: number }
  | { t: 'start' }
  | { t: 'end' }
  | { t: 'lobby' }
  | { t: 'kick'; id: number }
  | { t: 'clear' }

export type PlayerMessage =
  | { t: 'ping' }
  | { t: 'joined'; token: string; id: number; name: string }
  | { t: 'needName'; reason?: string }
  | { t: 'state'; phase: Phase; goal: number; remainMs: number; racing: boolean }
  // received: 이 연결에서 서버가 받은 누적 터치 수 (화면 숫자 보정용)
  | { t: 'me'; count: number; received: number; rank: number; total: number; finishMs: number | null }

export type HostMessage =
  | { t: 'ping' }
  | { t: 'denied' }
  | {
      t: 'host'
      phase: Phase
      goal: number
      remainMs: number
      limitMs: number
      joinUrl: string | null
      players: RosterEntry[]
    }
  | { t: 'tick'; elapsedMs: number; standings: Standing[] }
