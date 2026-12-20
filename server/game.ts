import { randomUUID } from 'node:crypto'
import { GOALS, NAME_MAX } from '../lib/protocol.ts'
import type { HostMessage, Phase, PlayerMessage, Standing } from '../lib/protocol.ts'

const COUNTDOWN_MS = 3000
const TICK_MS = 80
const RANK_EVERY_TICKS = 5
const MAX_PLAYERS = 300
// 사람이 낼 수 있는 속도를 넘는 터치(매크로 등)는 버린다
const MAX_TAPS_PER_SEC = 20
const TAP_GRACE = 5
// 연결이 끊긴 사람을 이 시간까지만 기다린다
const OFFLINE_GRACE_MS = 10_000
// 전원 완주 후 결과 화면으로 넘어가기까지의 여유
const FINISH_HOLD_MS = 2000

export type Send<T> = (message: T) => void

export interface Player {
  id: number
  token: string
  name: string
  send: Send<PlayerMessage> | null
  offlineSince: number
  racing: boolean
  count: number
  received: number
  lastTapAt: number
  finishedAt: number | null
}

export class Game {
  private phase: Phase = 'lobby'
  private goal: number = GOALS[1].taps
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

  constructor(joinUrl: string | null) {
    this.joinUrl = joinUrl
    setInterval(() => this.loop(), TICK_MS)
  }

  // ── 참가자 ──────────────────────────────

  join(rawName: string, send: Send<PlayerMessage>): Player | null {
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
      racing: this.phase === 'countdown',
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

  tap(player: Player, n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 1000) return
    player.received += n
    if (this.phase !== 'racing' || !player.racing || player.finishedAt !== null) return
    const now = performance.now()
    const ceiling = Math.floor(TAP_GRACE + ((now - this.startedAt) / 1000) * MAX_TAPS_PER_SEC)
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
    send(this.tickMessage())
  }

  removeHost(send: Send<HostMessage>) {
    this.hosts.delete(send)
  }

  setGoal(goal: number) {
    if (this.phase !== 'lobby' || !GOALS.some((g) => g.taps === goal)) return
    this.goal = goal
    this.broadcastState()
  }

  start() {
    const online = [...this.players.values()].filter((p) => p.send)
    if (this.phase !== 'lobby' || online.length === 0) return
    for (const p of this.players.values()) {
      p.racing = p.send !== null
      p.count = 0
      p.lastTapAt = 0
      p.finishedAt = null
    }
    this.phase = 'countdown'
    this.countdownEndsAt = performance.now() + COUNTDOWN_MS
    this.broadcastState()
  }

  end() {
    if (this.phase !== 'racing') return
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
      this.sendHosts(this.tickMessage())
      this.checkFinish(now)
    }
    if (this.rosterDirty) this.sendHosts(this.hostState())
  }

  private checkFinish(now: number) {
    const done = this.racers().every(
      (p) => p.finishedAt !== null || (!p.send && now - p.offlineSince > OFFLINE_GRACE_MS),
    )
    this.allDoneAt = done ? (this.allDoneAt ?? now) : null
    const held = this.allDoneAt !== null && now - this.allDoneAt > FINISH_HOLD_MS
    if (held || now - this.startedAt > this.limitMs()) this.end()
  }

  private racers() {
    return [...this.players.values()].filter((p) => p.racing)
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
    return this.goal * 400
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
    if (this.phase === 'countdown') p.racing = true
    p.send?.({ t: 'joined', token: p.token, id: p.id, name: p.name })
    this.sendState(p)
    this.sendRank(p)
    this.rosterDirty = true
  }

  private remainMs() {
    return this.phase === 'countdown' ? Math.max(0, this.countdownEndsAt - performance.now()) : 0
  }

  private sendState(p: Player) {
    p.send?.({
      t: 'state',
      phase: this.phase,
      goal: this.goal,
      remainMs: this.remainMs(),
      racing: p.racing,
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

  private broadcastState() {
    for (const p of this.players.values()) this.sendState(p)
    this.sendHosts(this.hostState())
    this.sendHosts(this.tickMessage())
  }

  private sendHosts(message: HostMessage) {
    for (const send of this.hosts) send(message)
  }

  private hostState(): HostMessage {
    this.rosterDirty = false
    return {
      t: 'host',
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
      })),
    }
  }

  private tickMessage(): HostMessage {
    const end = this.phase === 'racing' ? performance.now() : this.endedAt
    const started = this.phase === 'racing' || this.phase === 'results'
    return {
      t: 'tick',
      elapsedMs: started ? Math.round(end - this.startedAt) : 0,
      standings: this.ranked().map(
        (p, i): Standing => [p.id, p.count, i + 1, this.finishMs(p)],
      ),
    }
  }
}
