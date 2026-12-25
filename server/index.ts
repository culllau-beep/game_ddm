import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { WebSocketServer } from 'ws'
import type { WebSocket } from 'ws'
import type { ClientMessage, HostMessage, PlayerMessage } from '../lib/protocol.ts'
import { Game } from './game.ts'
import type { Player } from './game.ts'

const dev = process.argv.includes('--dev')
Object.assign(process.env, { NODE_ENV: dev ? 'development' : 'production' })
const { default: next } = await import('next')

const port = Number(process.env.PORT ?? 3000)
// ADMIN_PIN을 정하면 관리자 번호를 물어보고, 정하지 않으면 누구나 /admin으로 바로 들어온다
const pin = process.env.ADMIN_PIN || null
const HEARTBEAT_MS = 5000
const MAX_MISSED = 3

/** 같은 와이파이의 휴대폰이 접속할 수 있는 이 컴퓨터의 주소 */
function lanUrl() {
  const address = Object.values(networkInterfaces())
    .flat()
    .find((i) => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
  return address ? `http://${address.address}:${port}` : null
}

const publicUrl = process.env.PUBLIC_URL?.replace(/\/$/, '') || null
const game = new Game(publicUrl ?? lanUrl())

// Next는 넘겨받은 서버에 업그레이드 처리기를 자동 등록한다.
// 게임용 소켓(/ws)과 충돌하지 않도록 듣지 않는 서버를 넘기고, 필요한 요청만 전달한다.
const nextUpgrades = createServer()
const app = next({ dev, httpServer: nextUpgrades })
await app.prepare()
const handle = app.getRequestHandler()

const server = createServer((req, res) => void handle(req, res))
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 })

server.on('upgrade', (req, socket, head) => {
  if (req.url?.split('?')[0] === '/ws') {
    wss.handleUpgrade(req, socket, head, (ws) => accept(ws))
  } else if (!nextUpgrades.emit('upgrade', req, socket, head)) {
    socket.destroy()
  }
})

function accept(ws: WebSocket) {
  const send = (message: PlayerMessage | HostMessage) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message))
  }
  let player: Player | null = null
  let isHost = false
  let checkingPin = false
  let missed = 0

  const heartbeat = setInterval(() => {
    if (++missed > MAX_MISSED) return ws.terminate()
    ws.ping()
    send({ t: 'ping' })
  }, HEARTBEAT_MS)

  ws.on('pong', () => (missed = 0))
  ws.on('error', () => ws.terminate())
  ws.on('close', () => {
    clearInterval(heartbeat)
    if (player) game.disconnect(player, send)
    game.removeHost(send)
  })

  ws.on('message', (data) => {
    let message: ClientMessage
    try {
      message = JSON.parse(data.toString())
    } catch {
      return
    }
    if (!message || typeof message !== 'object') return

    switch (message.t) {
      case 'join':
        // 관리자가 내보낸 뒤에는 같은 연결로 다시 입장할 수 있다
        if (player?.send === send || isHost) return
        player = game.join(String(message.name ?? ''), send, message.team, message.leg)
        return
      case 'resume':
        if (player?.send === send || isHost) return
        player = game.resume(String(message.token), send)
        return
      case 'tap':
        if (player?.send === send) game.tap(player, message.n)
        return
      case 'team':
        if (player?.send === send) game.chooseTeam(player, message.team)
        return
      case 'zone':
        if (player?.send === send) game.chooseZone(player, message.team, message.leg)
        return
      case 'answer':
        if (player?.send === send) game.answer(player, message.index, message.choices)
        return
      case 'auth': {
        if (checkingPin || isHost || player) return
        if (pin === null || String(message.pin) === pin) {
          isHost = true
          game.addHost(send)
          return
        }
        // 번호를 마구 찍어보지 못하게 응답을 늦춘다
        checkingPin = true
        setTimeout(() => {
          checkingPin = false
          send({ t: 'denied' })
        }, 1000)
        return
      }
    }

    if (!isHost) return
    switch (message.t) {
      case 'mode':
        return game.setMode(message.mode)
      case 'goal':
        return game.setGoal(message.goal)
      case 'tugTime':
        return game.setTugTime(message.ms)
      case 'relayDistance':
        return game.setRelayDistance(message.per)
      case 'quizReveal':
        return game.quizReveal()
      case 'quizNext':
        return game.quizNext()
      case 'start':
        return game.start()
      case 'end':
        return game.end()
      case 'lobby':
        return game.toLobby()
      case 'kick':
        return game.kick(message.id)
      case 'clear':
        return game.clear()
    }
  })
}

server.listen(port, () => {
  console.log('')
  console.log('  동대문 운동회 서버가 켜졌습니다')
  console.log(`  관리자 화면 : http://localhost:${port}/admin`)
  console.log(`  관리자 번호 : ${pin ?? '없음 (누구나 /admin으로 바로 입장)'}`)
  console.log(`  참가자 주소 : ${publicUrl ?? lanUrl() ?? `http://localhost:${port}`}`)
  console.log('')
})
