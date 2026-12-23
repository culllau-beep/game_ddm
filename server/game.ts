import { randomUUID } from 'node:crypto'
import { GOALS, NAME_MAX, RELAY_DISTANCES, RELAY_LEGS, TUG_DURATIONS } from '../lib/protocol.ts'
import { QUIZ_QUESTIONS, QUIZ_TIME } from '../lib/quiz.ts'
import { QUIZ_ANSWERS, isCorrect } from '../lib/quizAnswers.ts'
import type {
  HostMessage,
  Mode,
  Phase,
  PlayerMessage,
  QuizStage,
  RelayStatus,
  ZoneScore,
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
// 이어달리기는 넉넉히 기다리고, 시간이 다 되면 더 멀리 간 교구가 이긴다
const RELAY_LIMIT_MS = 180_000
const RELAY_MIN_LENGTH = 20
// 달릴 차례인 구역이 이 시간 넘게 모두 끊겨 있으면 교구 전체가 대신 달린다
const RELAY_STALL_MS = 3000

const isLeg = (leg: unknown): leg is number =>
  Number.isInteger(leg) && (leg as number) >= 0 && (leg as number) < RELAY_LEGS

export type Send<T> = (message: T) => void

export interface Player {
  id: number
  token: string
  name: string
  send: Send<PlayerMessage> | null
  offlineSince: number
  racing: boolean
  team: Team | null
  leg: number | null
  count: number
  received: number
  lastTapAt: number
  finishedAt: number | null
  // 이어달리기에서 지금 구간에 보탠 터치 수. legStamp 구간이 바뀌면 0부터 센다
  legStamp: number
  legTaps: number
  // 퀴즈: 문제마다 고른 보기와 고르기까지 걸린 시간
  quizChoices: (number[] | undefined)[]
  quizMs: number[]
  quizScore: number
  quizTime: number
}

export class Game {
  // 행사 순서대로 퀴즈부터 시작한다
  private mode: Mode = 'quiz'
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
  private relayPer = RELAY_DISTANCES[1]
  private relayLeg: [number, number] = [0, 0]
  private relayProgress: [number, number] = [0, 0]
  private relayLengths: [number[], number[]] = [[], []]
  private relayRunners: [number[], number[]] = [[], []]
  private relaySplits: [number[], number[]] = [[], []]
  private relayMembers: [number[], number[]] = [[], []]
  private legStartedAt: [number, number] = [0, 0]
  private noRunnerSince: [number | null, number | null] = [null, null]
  private stalled: [boolean, boolean] = [false, false]
  private quizIndex = 0
  private quizStage: QuizStage = 'open'
  private quizOpenedAt = 0
  private quizEndsAt = 0

  constructor(joinUrl: string | null) {
    this.joinUrl = joinUrl
    setInterval(() => this.loop(), TICK_MS)
  }

  // ── 참가자 ──────────────────────────────

  /** team, leg: 입장할 때 고른 교구와 구역. 없으면 대기 화면에서 고른다 */
  join(rawName: string, send: Send<PlayerMessage>, team?: unknown, leg?: unknown): Player | null {
    const name = [...rawName.replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('')
    if (!name) {
      send({ t: 'needName', reason: '이름을 입력해 주세요.' })
      return null
    }
    if (this.players.size >= MAX_PLAYERS) {
      send({ t: 'needName', reason: '참가 인원이 가득 찼어요.' })
      return null
    }
    const validTeam = team === 0 || team === 1 ? team : null
    const player: Player = {
      id: this.nextId++,
      token: randomUUID(),
      name: this.uniqueName(name),
      send,
      offlineSince: 0,
      // 이미 출발한 경기에는 끼어들 수 없고 다음 경기부터 뛴다
      racing: false,
      team: validTeam,
      leg: validTeam !== null && isLeg(leg) ? leg : null,
      count: 0,
      received: 0,
      lastTapAt: 0,
      finishedAt: null,
      legStamp: -1,
      legTaps: 0,
      quizChoices: [],
      quizMs: [],
      quizScore: 0,
      quizTime: 0,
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
    // 교구를 바꾸면 그 교구의 구역은 다시 골라야 한다
    if (player.team !== team) player.leg = null
    player.team = team
    this.sendState(player)
    this.rosterDirty = true
  }

  /** 이어달리기 구역 고르기. 경기 중에는 바꿀 수 없다 */
  chooseZone(player: Player, team: unknown, leg: unknown) {
    if (this.mode !== 'relay' || (team !== 0 && team !== 1) || !isLeg(leg)) return
    if (this.phase !== 'lobby' && this.phase !== 'results') return
    player.team = team
    player.leg = leg
    this.sendState(player)
    this.rosterDirty = true
  }

  tap(player: Player, n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 1000) return
    player.received += n
    if (this.phase !== 'racing' || !player.racing || player.finishedAt !== null) return
    if (this.mode === 'quiz') return
    const now = performance.now()
    if (this.mode === 'relay') return this.relayTap(player, n, now)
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

  /** 달리기·줄다리기·이어달리기를 오간다. 경기 중에는 바꿀 수 없다 */
  setMode(mode: unknown) {
    if (mode !== 'quiz' && mode !== 'race' && mode !== 'tug' && mode !== 'relay') return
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

  setRelayDistance(per: number) {
    if (this.mode !== 'relay' || this.phase !== 'lobby' || !RELAY_DISTANCES.includes(per)) return
    this.relayPer = per
    this.broadcastState()
  }

  start() {
    if (this.phase !== 'lobby') return
    const tug = this.mode === 'tug'
    const ready = (p: Player) => p.send !== null && this.eligible(p)
    const entrants = [...this.players.values()].filter(ready)
    if (entrants.length === 0) return
    const bothTeams = ([0, 1] as const).every((team) => entrants.some((p) => p.team === team))
    // 두 교구가 겨루는 줄다리기와 이어달리기만 양쪽 모두 사람이 있어야 한다
    if ((this.mode === 'tug' || this.mode === 'relay') && !bothTeams) return

    for (const p of this.players.values()) {
      p.racing = ready(p)
      p.count = 0
      p.lastTapAt = 0
      p.finishedAt = null
      p.legStamp = -1
      p.legTaps = 0
      p.quizChoices = []
      p.quizMs = []
      p.quizScore = 0
      p.quizTime = 0
    }
    if (this.mode === 'relay') this.setupRelay(entrants)
    if (this.mode === 'quiz') this.quizIndex = 0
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
    if (this.mode === 'relay' && this.winner === null) {
      // 시간이 다 되면 더 멀리 간 교구가 이긴다
      const lead = this.relayDistance(0) - this.relayDistance(1)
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
      this.legStartedAt = [now, now]
      this.allDoneAt = null
      if (this.mode === 'quiz') this.openQuestion(0, now)
      this.broadcastState()
    }
    if (this.phase === 'racing' && this.mode === 'quiz') {
      this.quizLoop(now)
    } else if (this.phase === 'racing') {
      this.ticks++
      if (this.ticks % RANK_EVERY_TICKS === 0) this.sendRanks()
      if (this.mode === 'tug' && this.ticks % TUG_EVERY_TICKS === 0) this.sendTug()
      if (this.mode === 'relay') {
        this.checkStalled(now)
        if (this.ticks % TUG_EVERY_TICKS === 0) this.sendRelay()
      }
      this.sendHosts(this.progressMessage())
      this.checkFinish(now)
    }
    if (this.rosterDirty) this.sendHosts(this.hostState())
  }

  private checkFinish(now: number) {
    if (now - this.startedAt > this.limitMs()) return this.end()
    if (this.mode !== 'race') return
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
    if (this.mode === 'quiz') return 0
    if (this.mode === 'tug') return this.tugMs
    if (this.mode === 'relay') return RELAY_LIMIT_MS
    return this.goal * 400
  }

  /** 이 경기에 나설 수 있는 사람: 줄다리기는 교구, 이어달리기는 구역까지 골라야 한다 */
  private eligible(p: Player) {
    if (this.mode === 'tug') return p.team !== null
    if (this.mode === 'relay') return p.team !== null && p.leg !== null
    return true
  }

  // ── 퀴즈 ────────────────────────────────

  /** 참가자가 보기를 고른다. 답이 마감되기 전까지는 바꿀 수 있다. 빈 배열이면 선택을 지운다 */
  answer(player: Player, index: unknown, choices: unknown) {
    if (this.mode !== 'quiz' || this.phase !== 'racing' || !player.racing) return
    if (index !== this.quizIndex || this.quizStage !== 'open' || !Array.isArray(choices)) return
    const question = QUIZ_QUESTIONS[this.quizIndex]
    const valid = choices.every((c) => Number.isInteger(c) && c >= 0 && c < question.choices.length)
    const picked = [...new Set(choices as number[])].sort((a, b) => a - b)
    if (!valid || (!question.multi && picked.length > 1)) return
    if (picked.length === 0) {
      player.quizChoices[this.quizIndex] = undefined
    } else {
      player.quizChoices[this.quizIndex] = picked
      player.quizMs[this.quizIndex] = Math.round(performance.now() - this.quizOpenedAt)
    }
    this.sendQuiz(player)
  }

  /** 정답 공개. 아직 답을 고르는 중이면 먼저 마감한다 */
  quizReveal() {
    if (this.mode !== 'quiz' || this.phase !== 'racing' || this.quizStage === 'reveal') return
    const answer = QUIZ_ANSWERS[this.quizIndex].answer
    for (const p of this.racers()) {
      const picked = p.quizChoices[this.quizIndex]
      if (!picked || !isCorrect(picked, answer)) continue
      p.quizScore++
      p.quizTime += p.quizMs[this.quizIndex] ?? 0
    }
    this.quizStage = 'reveal'
    this.sendQuizAll()
    this.sendHosts(this.progressMessage())
  }

  /** 다음 문제로. 마지막 문제였으면 결과 화면으로 간다 */
  quizNext() {
    if (this.mode !== 'quiz' || this.phase !== 'racing' || this.quizStage !== 'reveal') return
    if (this.quizIndex + 1 >= QUIZ_QUESTIONS.length) return this.end()
    this.openQuestion(this.quizIndex + 1, performance.now())
    this.sendQuizAll()
    this.sendHosts(this.progressMessage())
  }

  private openQuestion(index: number, now: number) {
    this.quizIndex = index
    this.quizStage = 'open'
    this.quizOpenedAt = now
    this.quizEndsAt = now + QUIZ_TIME[QUIZ_QUESTIONS[index].kind]
  }

  /**
   * 시간이 다 되거나 접속한 사람이 모두 고르면 답을 마감한다.
   * 복수 선택 문제는 하나만 고르고 더 고르는 중일 수 있으므로 시간까지 기다린다
   */
  private quizLoop(now: number) {
    if (this.quizStage === 'open') {
      const online = this.racers().filter((p) => p.send)
      const everyone =
        !QUIZ_QUESTIONS[this.quizIndex].multi &&
        online.length > 0 &&
        online.every((p) => p.quizChoices[this.quizIndex] !== undefined)
      if (now >= this.quizEndsAt || everyone) {
        this.quizStage = 'closed'
        this.sendQuizAll()
      }
    }
    this.sendHosts(this.progressMessage())
  }

  /** 맞힌 수가 많은 순, 같으면 맞힌 문제를 빨리 고른 순 */
  private quizRanked() {
    return this.racers().sort(
      (a, b) => b.quizScore - a.quizScore || a.quizTime - b.quizTime || a.id - b.id,
    )
  }

  /** 구역 순위: 인원이 달라도 공평하도록 1인당 평균 맞힌 수로 견준다 */
  private zoneScores(): ZoneScore[] {
    const zones = new Map<string, { team: Team; leg: number; score: number; time: number; members: number }>()
    for (const p of this.racers()) {
      if (p.team === null || p.leg === null) continue
      const key = `${p.team}-${p.leg}`
      const zone = zones.get(key) ?? { team: p.team, leg: p.leg, score: 0, time: 0, members: 0 }
      zone.score += p.quizScore
      zone.time += p.quizTime
      zone.members++
      zones.set(key, zone)
    }
    return [...zones.values()]
      .sort((a, b) => b.score / b.members - a.score / a.members || a.time / a.members - b.time / b.members)
      .map((z): ZoneScore => [z.team, z.leg, Math.round((z.score / z.members) * 100) / 100, z.members])
  }

  private quizRemainMs() {
    return this.quizStage === 'open' ? Math.max(0, Math.round(this.quizEndsAt - performance.now())) : 0
  }

  private sendQuiz(p: Player, order = this.quizRanked()) {
    const rank = order.indexOf(p) + 1
    p.send?.({
      t: 'quiz',
      index: this.quizIndex,
      stage: this.quizStage,
      remainMs: this.quizRemainMs(),
      answer: this.quizStage === 'reveal' || this.phase === 'results' ? QUIZ_ANSWERS[this.quizIndex].answer : null,
      myChoices: p.quizChoices[this.quizIndex] ?? null,
      score: p.quizScore,
      rank,
      total: order.length,
    })
  }

  private sendQuizAll() {
    const order = this.quizRanked()
    for (const p of this.players.values()) this.sendQuiz(p, order)
  }

  private quizTick(): HostMessage {
    const racers = this.racers()
    const counts = QUIZ_QUESTIONS[this.quizIndex].choices.map(() => 0)
    const answer = QUIZ_ANSWERS[this.quizIndex].answer
    let answered = 0
    let correct = 0
    for (const p of racers) {
      const picked = p.quizChoices[this.quizIndex]
      if (!picked) continue
      for (const choice of picked) counts[choice]++
      answered++
      if (isCorrect(picked, answer)) correct++
    }
    return {
      t: 'quizTick',
      index: this.quizIndex,
      stage: this.quizStage,
      remainMs: this.quizRemainMs(),
      answered,
      players: racers.filter((p) => p.send).length,
      counts,
      correct,
      ranking: this.quizRanked()
        .slice(0, 10)
        .map((p): [number, number, number] => [p.id, p.quizScore, p.quizTime]),
      zones: this.zoneScores(),
    }
  }

  // ── 이어달리기 ──────────────────────────

  private setupRelay(entrants: Player[]) {
    this.winner = null
    this.relayLeg = [0, 0]
    this.relayProgress = [0, 0]
    this.relaySplits = [[], []]
    this.noRunnerSince = [null, null]
    this.stalled = [false, false]
    for (const team of [0, 1] as const) {
      const members = Array.from(
        { length: RELAY_LEGS },
        (_, leg) => entrants.filter((p) => p.team === team && p.leg === leg).length,
      )
      // 사람이 없는 구역은 바로 앞 구역이, 앞에도 없으면 뒤 구역이 대신 뛴다
      const runners = members.map((_, leg) => {
        for (let i = leg; i >= 0; i--) if (members[i] > 0) return i
        for (let i = leg + 1; i < RELAY_LEGS; i++) if (members[i] > 0) return i
        return leg
      })
      this.relayMembers[team] = members
      this.relayRunners[team] = runners
      // 구간 거리를 뛰는 구역 인원에 맞추면, 인원이 달라도 걸리는 시간이 비슷하다
      this.relayLengths[team] = runners.map((zone) =>
        Math.max(RELAY_MIN_LENGTH, this.relayPer * members[zone]),
      )
    }
  }

  private relayTap(player: Player, n: number, now: number) {
    const team = player.team
    if (team === null || player.leg === null || this.winner !== null) return
    const leg = this.relayLeg[team]
    if (leg >= RELAY_LEGS) return
    if (this.relayRunners[team][leg] !== player.leg && !this.stalled[team]) return

    if (player.legStamp !== leg) {
      player.legStamp = leg
      player.legTaps = 0
    }
    // 차례를 기다리는 동안 모아 둔 터치를 한꺼번에 쏟지 못하게, 구간이 시작된 때부터 센다
    const ceiling = Math.floor(TAP_GRACE + ((now - this.legStartedAt[team]) / 1000) * MAX_TAPS_PER_SEC)
    const remaining = this.relayLengths[team][leg] - this.relayProgress[team]
    const added = Math.min(player.legTaps + n, ceiling) - player.legTaps
    const used = Math.min(added, remaining)
    if (used <= 0) return
    player.legTaps += used
    player.count += used
    player.lastTapAt = now
    this.relayProgress[team] += used
    if (this.relayProgress[team] < this.relayLengths[team][leg]) return

    // 바통 넘기기
    this.relaySplits[team].push(Math.round(now - this.startedAt))
    this.relayLeg[team] = leg + 1
    this.relayProgress[team] = 0
    this.legStartedAt[team] = now
    this.noRunnerSince[team] = null
    this.stalled[team] = false
    if (leg + 1 >= RELAY_LEGS) {
      this.winner = team
      this.end()
      return
    }
    this.checkStalled(now)
    this.sendRelay()
  }

  /** 달릴 차례인 구역이 모두 끊겨 있으면 잠시 기다렸다가 교구 전체가 대신 달리게 한다 */
  private checkStalled(now: number) {
    for (const team of [0, 1] as const) {
      const leg = this.relayLeg[team]
      if (leg >= RELAY_LEGS) continue
      const zone = this.relayRunners[team][leg]
      let present = false
      for (const p of this.players.values()) {
        if (p.send && p.racing && p.team === team && p.leg === zone) {
          present = true
          break
        }
      }
      if (present) {
        this.noRunnerSince[team] = null
        this.stalled[team] = false
      } else {
        this.noRunnerSince[team] ??= now
        this.stalled[team] = now - this.noRunnerSince[team] > RELAY_STALL_MS
      }
    }
  }

  /** 구간 수로 잰 진행 거리. 2.5면 두 구간 반을 간 것 */
  private relayDistance(team: Team) {
    const leg = this.relayLeg[team]
    if (leg >= RELAY_LEGS) return RELAY_LEGS
    return leg + this.relayProgress[team] / (this.relayLengths[team][leg] || 1)
  }

  private relayStatus(): RelayStatus {
    const length = ([0, 1] as const).map((team) => {
      const leg = this.relayLeg[team]
      return leg < RELAY_LEGS ? (this.relayLengths[team][leg] ?? 0) : 0
    }) as [number, number]
    return {
      leg: [...this.relayLeg],
      progress: [...this.relayProgress],
      length,
      runners: [[...this.relayRunners[0]], [...this.relayRunners[1]]],
      splits: [[...this.relaySplits[0]], [...this.relaySplits[1]]],
      stalled: [...this.stalled],
      winner: this.winner,
    }
  }

  private sendRelay() {
    const message: PlayerMessage = { t: 'relay', ...this.relayStatus() }
    for (const p of this.players.values()) p.send?.(message)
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
    if (this.phase === 'countdown') p.racing = this.eligible(p)
    // 이어달리기는 늦게 온 사람도 자기 구역 차례가 오면 같이 뛸 수 있다
    if (this.mode === 'relay' && this.phase === 'racing' && this.eligible(p)) p.racing = true
    // 퀴즈는 늦게 와도 지금 문제부터 풀 수 있다
    if (this.mode === 'quiz' && this.phase === 'racing') p.racing = true
    p.send?.({ t: 'joined', token: p.token, id: p.id, name: p.name })
    this.sendState(p)
    this.sendRank(p)
    if (this.mode === 'tug') p.send?.({ t: 'tug', ...this.tugStatus() })
    if (this.mode === 'relay') p.send?.({ t: 'relay', ...this.relayStatus() })
    if (this.mode === 'quiz') this.sendQuiz(p)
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
      leg: p.leg,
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
    if (this.mode === 'relay') this.sendRelay()
    if (this.mode === 'quiz') this.sendQuizAll()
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
      relayPer: this.relayPer,
      joinUrl: this.joinUrl,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        online: p.send !== null,
        racing: p.racing,
        team: p.team,
        leg: p.leg,
      })),
    }
  }

  /** 팀별로 가장 많이 두드린 사람 [id, 터치 수] */
  private teamBest() {
    const order = this.ranked()
    return ([0, 1] as const).map((team) =>
      order
        .filter((p) => p.team === team && p.count > 0)
        .slice(0, TUG_BEST)
        .map((p): [number, number] => [p.id, p.count]),
    ) as [[number, number][], [number, number][]]
  }

  /** 관리자 화면에 보낼 경기 진행 상황 */
  private progressMessage(): HostMessage {
    if (this.mode === 'quiz') return this.quizTick()
    if (this.mode === 'tug') {
      return {
        t: 'tugTick',
        elapsedMs: this.elapsedMs(),
        members: this.teamSizes(),
        best: this.teamBest(),
        ...this.tugStatus(),
      }
    }
    if (this.mode === 'relay') {
      return {
        t: 'relayTick',
        elapsedMs: this.elapsedMs(),
        members: [[...this.relayMembers[0]], [...this.relayMembers[1]]],
        best: this.teamBest(),
        ...this.relayStatus(),
      }
    }
    return {
      t: 'tick',
      elapsedMs: this.elapsedMs(),
      standings: this.ranked().map((p, i): Standing => [p.id, p.count, i + 1, this.finishMs(p)]),
    }
  }
}
