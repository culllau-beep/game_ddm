import { randomUUID } from 'node:crypto'
import { GOALS, NAME_MAX, TUG_DURATIONS } from '../lib/protocol.ts'
import type {
  HostMessage,
  Mode,
  Phase,
  PlayerMessage,
  Standing,
  Team,
  TugStatus,
  TugWinner,
} from '../lib/protocol.ts'

const COUNTDOWN_MS = 3000
const TICK_MS = 80
const RANK_EVERY_TICKS = 5
// 줄다리기는 줄이 움직이는 게 보여야 하므로 휴대폰에도 자주 알린다
const TUG_EVERY_TICKS = 2
const MAX_PLAYERS = 300
// 사람이 낼 수 있는 속도를 넘는 터치(매크로 등)는 버린다
const MAX_TAPS_PER_SEC = 20
const TAP_GRACE = 5
// 연결이 끊긴 사람을 이 시간까지만 기다린다
const OFFLINE_GRACE_MS = 10_000
// 전원 완주 후 결과 화면으로 넘어가기까지의 여유
const FINISH_HOLD_MS = 2000
// 줄다리기는 두 팀의 터치 수 차이가 (큰 팀 인원 × 이 값)만큼 벌어지면 끝난다
const TUG_MARGIN_PER_PERSON = 15
const TUG_MIN_MARGIN = 60
// 결과 화면에 팀별로 보여 줄 힘센 사람 수
const TUG_BEST = 5

export type Send<T> = (message: T) => void

export interface Player {
  id: number
  token: string
  name: string
  send: Send<PlayerMessage> | null
  offlineSince: number
  racing: boolean
  team: Team | null
  count: number
  received: number
  lastTapAt: number
  finishedAt: number | null
}

export class Game {
  private mode: Mode = 'race'
  private phase: Phase = 'lobby'
  private goal: number = GOALS[0]
  private players = new Map<string, Player>()
  private hosts = new Set<Send<HostMessage>>()
  private nextId = 1
  private countdownEndsAt = 0
  private startedAt = 0
  private endedAt = 0
  private allDoneAt: number | null = null
  private rosterDirty = false
  private ticks = 0
  private joinUrl: string | null
  private totals: [number, number] = [0, 0]
  private margin = TUG_MIN_MARGIN
  private winner: TugWinner = null
  private tugMs = TUG_DURATIONS.at(-1)!

  constructor(joinUrl: string | null) {
    this.joinUrl = joinUrl
    setInterval(() => this.loop(), TICK_MS)
  }

  // ── 참가자 ──────────────────────────────

  /** team: 입장할 때 고른 교구. 없으면 줄다리기 대기 화면에서 고른다 */
  join(rawName: string, send: Send<PlayerMessage>, team?: unknown): Player | null {
    const name = [...rawName.replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('')
    if (!name) {
      send({ t: 'needName', reason: '이름을 입력해 주세요.' })
      return null
    }
    if (this.players.size >= MAX_PLAYERS) {
      send({ t: 'needName', reason: '참가 인원이 가득 찼어요.' })
      return null
    }
    const player: Player = {
      id: this.nextId++,
      token: randomUUID(),
      name: this.uniqueName(name),
      send,
      offlineSince: 0,
      // 이미 출발한 경기에는 끼어들 수 없고 다음 경기부터 뛴다
      racing: false,
      team: team === 0 || team === 1 ? team : null,
      count: 0,
      received: 0,
      lastTapAt: 0,
      finishedAt: null,
    }
    this.players.set(player.token, player)
    this.welcome(player)
    return player
  }

  resume(token: string, send: Send<PlayerMessage>): Player | null {
    const player = this.players.get(token)
    if (!player) {
      send({ t: 'needName' })
      return null
    }
    player.send = send
    player.received = 0
    this.welcome(player)
    return player
  }

  /** 같은 참가자가 새 연결로 다시 들어왔다면 이전 연결의 종료는 무시한다 */
  disconnect(player: Player, send: Send<PlayerMessage>) {
    if (player.send !== send) return
    player.send = null
    player.offlineSince = performance.now()
    this.rosterDirty = true
  }

  /** 줄다리기 팀 고르기. 경기 중에는 바꿀 수 없다 */
  chooseTeam(player: Player, team: unknown) {
    if (this.mode !== 'tug' || (team !== 0 && team !== 1)) return
    if (this.phase !== 'lobby' && this.phase !== 'results') return
    player.team = team
    this.sendState(player)
    this.rosterDirty = true
  }

  tap(player: Player, n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 1000) return
    player.received += n
    if (this.phase !== 'racing' || !player.racing || player.finishedAt !== null) return
    const now = performance.now()
    const ceiling = Math.floor(TAP_GRACE + ((now - this.startedAt) / 1000) * MAX_TAPS_PER_SEC)

    if (this.mode === 'tug') {
      if (player.team === null || this.winner !== null) return
      const next = Math.min(player.count + n, ceiling)
      if (next <= player.count) return
      this.totals[player.team] += next - player.count
      player.count = next
      player.lastTapAt = now
      const lead = this.totals[0] - this.totals[1]
      if (Math.abs(lead) >= this.margin) {
        this.winner = lead > 0 ? 0 : 1
        this.end()
      }
      return
    }

    const next = Math.min(player.count + n, ceiling, this.goal)
    if (next <= player.count) return
    player.count = next
    player.lastTapAt = now
    if (next >= this.goal) {
      player.finishedAt = now
      this.sendRanks()
    }
  }

  // ── 관리자 ──────────────────────────────

  addHost(send: Send<HostMessage>) {
    this.hosts.add(send)
    send(this.hostState())
    send(this.progressMessage())
  }

  removeHost(send: Send<HostMessage>) {
    this.hosts.delete(send)
  }

  /** 달리기와 줄다리기를 오간다. 경기 중에는 바꿀 수 없다 */
  setMode(mode: unknown) {
    if (mode !== 'race' && mode !== 'tug') return
    if (this.phase === 'countdown' || this.phase === 'racing') return
    this.mode = mode
    this.phase = 'lobby'
    this.broadcastState()
  }

  setGoal(goal: number) {
    if (this.phase !== 'lobby' || !GOALS.includes(goal)) return
    this.goal = goal
    this.broadcastState()
  }

  setTugTime(ms: number) {
    if (this.mode !== 'tug' || this.phase !== 'lobby' || !TUG_DURATIONS.includes(ms)) return
    this.tugMs = ms
    this.broadcastState()
  }

  start() {
    if (this.phase !== 'lobby') return
    const tug = this.mode === 'tug'
    const ready = (p: Player) => p.send !== null && (!tug || p.team !== null)
    const entrants = [...this.players.values()].filter(ready)
    if (entrants.length === 0) return
    if (tug && !([0, 1] as const).every((team) => entrants.some((p) => p.team === team))) return

    for (const p of this.players.values()) {
      p.racing = ready(p)
      p.count = 0
      p.lastTapAt = 0
      p.finishedAt = null
    }
    if (tug) {
      const sizes = this.teamSizes()
      this.totals = [0, 0]
      this.winner = null
      this.margin = Math.max(TUG_MIN_MARGIN, TUG_MARGIN_PER_PERSON * Math.max(...sizes))
    }
    this.phase = 'countdown'
    this.countdownEndsAt = performance.now() + COUNTDOWN_MS
    this.broadcastState()
  }

  end() {
    if (this.phase !== 'racing') return
    if (this.mode === 'tug' && this.winner === null) {
      const lead = this.totals[0] - this.totals[1]
      this.winner = lead === 0 ? 'draw' : lead > 0 ? 0 : 1
    }
    this.phase = 'results'
    this.endedAt = performance.now()
    this.broadcastState()
    this.sendRanks()
  }

  toLobby() {
    if (this.phase !== 'results') return
    this.phase = 'lobby'
    this.broadcastState()
  }

  kick(id: number) {
    for (const p of this.players.values()) {
      if (p.id === id) this.remove(p)
    }
  }

  clear() {
    if (this.phase !== 'lobby') return
    for (const p of [...this.players.values()]) this.remove(p)
  }

  // ── 내부 ────────────────────────────────

  private loop() {
    const now = performance.now()
    if (this.phase === 'countdown' && now >= this.countdownEndsAt) {
      this.phase = 'racing'
      this.startedAt = now
      this.allDoneAt = null
      this.broadcastState()
    }
    if (this.phase === 'racing') {
      this.ticks++
      if (this.ticks % RANK_EVERY_TICKS === 0) this.sendRanks()
      if (this.mode === 'tug' && this.ticks % TUG_EVERY_TICKS === 0) this.sendTug()
      this.sendHosts(this.progressMessage())
      this.checkFinish(now)
    }
    if (this.rosterDirty) this.sendHosts(this.hostState())
  }

  private checkFinish(now: number) {
    if (now - this.startedAt > this.limitMs()) return this.end()
    if (this.mode === 'tug') return
    const done = this.racers().every(
      (p) => p.finishedAt !== null || (!p.send && now - p.offlineSince > OFFLINE_GRACE_MS),
    )
    this.allDoneAt = done ? (this.allDoneAt ?? now) : null
    if (this.allDoneAt !== null && now - this.allDoneAt > FINISH_HOLD_MS) this.end()
  }

  private racers() {
    return [...this.players.values()].filter((p) => p.racing)
  }

  private teamSizes(): [number, number] {
    const racers = this.racers()
    return [racers.filter((p) => p.team === 0).length, racers.filter((p) => p.team === 1).length]
  }

  /** 완주자는 도착 순, 나머지는 많이 간 순. 같은 거리면 먼저 도달한 사람이 앞선다 */
  private ranked() {
    return this.racers().sort(
      (a, b) =>
        (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity) ||
        b.count - a.count ||
        a.lastTapAt - b.lastTapAt ||
        a.id - b.id,
    )
  }

  private finishMs(p: Player) {
    return p.finishedAt === null ? null : Math.round(p.finishedAt - this.startedAt)
  }

  private limitMs() {
    return this.mode === 'tug' ? this.tugMs : this.goal * 400
  }

  private elapsedMs() {
    if (this.phase === 'racing') return Math.round(performance.now() - this.startedAt)
    if (this.phase === 'results') return Math.round(this.endedAt - this.startedAt)
    return 0
  }

  private uniqueName(name: string) {
    const used = new Set([...this.players.values()].map((p) => p.name))
    let candidate = name
    for (let i = 2; used.has(candidate); i++) candidate = `${name}(${i})`
    return candidate
  }

  private remove(p: Player) {
    this.players.delete(p.token)
    p.send?.({ t: 'needName', reason: '관리자가 참가자를 정리했어요. 다시 입장해 주세요.' })
    p.send = null
    this.rosterDirty = true
  }

  private welcome(p: Player) {
    // 출발 순간에 잠깐 끊겨 있던 사람도 돌아오면 같이 뛴다
    if (this.phase === 'countdown') p.racing = this.mode === 'race' || p.team !== null
    p.send?.({ t: 'joined', token: p.token, id: p.id, name: p.name })
    this.sendState(p)
    this.sendRank(p)
    if (this.mode === 'tug') p.send?.({ t: 'tug', ...this.tugStatus() })
    this.rosterDirty = true
  }

  private remainMs() {
    return this.phase === 'countdown' ? Math.max(0, this.countdownEndsAt - performance.now()) : 0
  }

  private sendState(p: Player) {
    p.send?.({
      t: 'state',
      mode: this.mode,
      phase: this.phase,
      goal: this.goal,
      remainMs: this.remainMs(),
      racing: p.racing,
      team: p.team,
    })
  }

  private sendRank(p: Player, order = this.ranked()) {
    p.send?.({
      t: 'me',
      count: p.count,
      received: p.received,
      rank: order.indexOf(p) + 1,
      total: order.length,
      finishMs: this.finishMs(p),
    })
  }

  private sendRanks() {
    const order = this.ranked()
    for (const p of order) this.sendRank(p, order)
  }

  private tugStatus(): TugStatus {
    const pos = (this.totals[1] - this.totals[0]) / this.margin
    return {
      pos: Math.max(-1, Math.min(1, pos)),
      totals: [...this.totals],
      winner: this.winner,
    }
  }

  private sendTug() {
    const message: PlayerMessage = { t: 'tug', ...this.tugStatus() }
    for (const p of this.players.values()) p.send?.(message)
  }

  private broadcastState() {
    for (const p of this.players.values()) this.sendState(p)
    if (this.mode === 'tug') this.sendTug()
    this.sendHosts(this.hostState())
    this.sendHosts(this.progressMessage())
  }

  private sendHosts(message: HostMessage) {
    for (const send of this.hosts) send(message)
  }

  private hostState(): HostMessage {
    this.rosterDirty = false
    return {
      t: 'host',
      mode: this.mode,
      phase: this.phase,
      goal: this.goal,
      remainMs: this.remainMs(),
      limitMs: this.limitMs(),
      joinUrl: this.joinUrl,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        online: p.send !== null,
        racing: p.racing,
        team: p.team,
      })),
    }
  }

  /** 관리자 화면에 보낼 경기 진행 상황 */
  private progressMessage(): HostMessage {
    if (this.mode === 'tug') {
      const order = this.ranked()
      const best = ([0, 1] as const).map((team) =>
        order
          .filter((p) => p.team === team && p.count > 0)
          .slice(0, TUG_BEST)
          .map((p): [number, number] => [p.id, p.count]),
      ) as [[number, number][], [number, number][]]
      return {
        t: 'tugTick',
        elapsedMs: this.elapsedMs(),
        members: this.teamSizes(),
        best,
        ...this.tugStatus(),
      }
    }
    return {
      t: 'tick',
      elapsedMs: this.elapsedMs(),
      standings: this.ranked().map((p, i): Standing => [p.id, p.count, i + 1, this.finishMs(p)]),
    }
  }
}
