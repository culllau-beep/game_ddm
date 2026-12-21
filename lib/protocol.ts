// 서버와 브라우저가 함께 쓰는 메시지 규격

export type Phase = 'lobby' | 'countdown' | 'racing' | 'results'

/** race: 개인 달리기, tug: 팀 줄다리기, relay: 구역 이어달리기 */
export type Mode = 'race' | 'tug' | 'relay'

/** 관리자가 고를 수 있는 경기 길이(결승선까지 터치 수) */
export const GOALS: readonly number[] = [100, 200, 300, 400, 500]

export const NAME_MAX = 10

/** 줄다리기 팀 이름. 0번 팀은 화면 왼쪽, 1번 팀은 오른쪽에 선다 */
export const TEAMS = ['1교구', '2교구'] as const
export type Team = 0 | 1

/** 관리자가 고를 수 있는 줄다리기 시간(ms). 끝날 때 더 많이 당긴 팀이 이긴다 */
export const TUG_DURATIONS: readonly number[] = [20_000, 30_000]

/** 줄다리기·이어달리기 결과: 이긴 팀, 무승부, 또는 아직 진행 중(null) */
export type TugWinner = Team | 'draw' | null

/** 교구마다 구역 수. 이어달리기는 이 순서대로 바통을 넘긴다 */
export const RELAY_LEGS = 5

/** 이어달리기 한 구간 거리 = 구역 인원 × 이 값. 인원이 달라도 공평하게 한다 */
export const RELAY_DISTANCES: readonly number[] = [30, 50, 80]

/** 구역 이름. 1교구 0번 구역은 11구역, 2교구 4번 구역은 25구역 */
export const zoneName = (team: Team, leg: number) => `${(team + 1) * 10 + leg + 1}구역`

/** 관리자 화면에 보이는 참가자 정보 */
export interface RosterEntry {
  id: number
  name: string
  online: boolean
  racing: boolean
  team: Team | null
  // 구역 순서(0~4). 고르지 않았으면 null
  leg: number | null
}

/** [참가자 id, 터치 수, 등수, 완주 기록(ms) 또는 null] */
export type Standing = [id: number, count: number, rank: number, finishMs: number | null]

export type ClientMessage =
  | { t: 'join'; name: string; team?: Team; leg?: number }
  | { t: 'resume'; token: string }
  | { t: 'tap'; n: number }
  | { t: 'team'; team: Team }
  | { t: 'zone'; team: Team; leg: number }
  | { t: 'auth'; pin: string }
  | { t: 'mode'; mode: Mode }
  | { t: 'goal'; goal: number }
  | { t: 'tugTime'; ms: number }
  | { t: 'relayDistance'; per: number }
  | { t: 'start' }
  | { t: 'end' }
  | { t: 'lobby' }
  | { t: 'kick'; id: number }
  | { t: 'clear' }

/** pos: 줄 가운데 표시의 위치. -1이면 0번 팀, 1이면 1번 팀이 끝까지 당긴 것 */
export interface TugStatus {
  pos: number
  totals: [number, number]
  winner: TugWinner
}

/** 이어달리기 진행 상황. 배열은 모두 [1교구, 2교구] 순서 */
export interface RelayStatus {
  // 지금 달리는 구간(0~4). 5면 결승선을 통과한 것
  leg: [number, number]
  // 지금 구간에서 간 거리와 구간 전체 거리
  progress: [number, number]
  length: [number, number]
  // 구간마다 실제로 뛰는 구역. 사람이 없는 구역은 앞(없으면 뒤) 구역이 대신 뛴다
  runners: [number[], number[]]
  // 구간을 마친 시각(출발 후 ms)
  splits: [number[], number[]]
  // 달려야 할 구역이 모두 연결이 끊겨 교구 전체가 대신 달리는 중
  stalled: [boolean, boolean]
  winner: TugWinner
}

export type PlayerMessage =
  | { t: 'ping' }
  | { t: 'joined'; token: string; id: number; name: string }
  | { t: 'needName'; reason?: string }
  | {
      t: 'state'
      mode: Mode
      phase: Phase
      goal: number
      remainMs: number
      racing: boolean
      team: Team | null
      leg: number | null
    }
  // received: 이 연결에서 서버가 받은 누적 터치 수 (화면 숫자 보정용)
  | { t: 'me'; count: number; received: number; rank: number; total: number; finishMs: number | null }
  | ({ t: 'tug' } & TugStatus)
  | ({ t: 'relay' } & RelayStatus)

export type HostMessage =
  | { t: 'ping' }
  | { t: 'denied' }
  | {
      t: 'host'
      mode: Mode
      phase: Phase
      goal: number
      remainMs: number
      limitMs: number
      relayPer: number
      joinUrl: string | null
      players: RosterEntry[]
    }
  | { t: 'tick'; elapsedMs: number; standings: Standing[] }
  | ({
      t: 'tugTick'
      elapsedMs: number
      // 이번 경기에 나선 팀별 인원
      members: [number, number]
      // 팀별로 가장 많이 당긴 사람 [id, 터치 수]
      best: [[number, number][], [number, number][]]
    } & TugStatus)
  | ({
      t: 'relayTick'
      elapsedMs: number
      // 이번 경기에 나선 구역별 인원 [교구][구역]
      members: [number[], number[]]
      best: [[number, number][], [number, number][]]
    } & RelayStatus)
