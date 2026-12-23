// 리허설용 가상 참가자. 사용법: npm run bots -- 100 http://localhost:3000
import { WebSocket } from 'ws'
import type { PlayerMessage } from '../lib/protocol.ts'
import { QUIZ_QUESTIONS } from '../lib/quiz.ts'
import { QUIZ_ANSWERS } from '../lib/quizAnswers.ts'

const total = Number(process.argv[2] ?? 100)
const base = process.argv[3] ?? 'http://localhost:3000'
const url = `${base.replace(/^http/, 'ws').replace(/\/$/, '')}/ws`

const FAMILY = '김이박최정강조윤장임한오서신권황안송류홍'
const GIVEN = ['민준', '서연', '도윤', '지우', '하준', '수아', '은우', '지민', '예준', '하은', '유진', '현우']

for (let i = 0; i < total; i++) {
  const name = FAMILY[i % FAMILY.length] + GIVEN[(i * 7) % GIVEN.length]
  const tapsPerSec = 5 + Math.random() * 6
  const ws = new WebSocket(url)
  let timer: NodeJS.Timeout | undefined
  let answering = -1
  // 카운트다운 중에 고른 답은 서버가 받지 않으므로 문제가 열린 뒤에만 답한다
  let phase = 'lobby'

  // 입장할 때 두 교구로 번갈아 나뉘고, 교구 안에서는 다섯 구역에 고루 퍼진다
  const team = i % 2
  const leg = Math.floor(i / 2) % 5
  ws.on('open', () => ws.send(JSON.stringify({ t: 'join', name, team, leg })))
  ws.on('message', (data) => {
    const message = JSON.parse(data.toString()) as PlayerMessage
    // 퀴즈: 1~9초 생각한 뒤 열에 여섯 반쯤 맞힌다
    if (message.t === 'quiz' && phase === 'racing' && message.stage === 'open' && message.myChoices === null) {
      const { index } = message
      if (answering === index) return
      answering = index
      // 복수 정답 문제는 맞힐 때 정답을 모두 고르고, 틀릴 때는 하나만 고른다
      const count = QUIZ_QUESTIONS[index].choices.length
      const answer = QUIZ_ANSWERS[index].answer
      const choices = Math.random() < 0.65 ? answer : [Math.floor(Math.random() * count)]
      setTimeout(() => ws.send(JSON.stringify({ t: 'answer', index, choices })), 1000 + Math.random() * 8000)
      return
    }
    if (message.t !== 'state') return
    // 퀴즈를 다시 하면 1번 문제부터 또 답한다
    phase = message.phase
    if (message.phase !== 'racing') answering = -1
    if (message.mode === 'tug' && message.team === null && message.phase === 'lobby') {
      ws.send(JSON.stringify({ t: 'team', team }))
    }
    if (message.mode === 'relay' && message.leg === null && message.phase === 'lobby') {
      ws.send(JSON.stringify({ t: 'zone', team, leg }))
    }
    clearInterval(timer)
    if (message.phase !== 'racing' || !message.racing) return
    let owed = 0
    timer = setInterval(() => {
      // 사람처럼 속도가 조금씩 흔들리게 한다
      owed += (tapsPerSec / 10) * (0.5 + Math.random())
      const n = Math.floor(owed)
      owed -= n
      if (n > 0) ws.send(JSON.stringify({ t: 'tap', n }))
    }, 100)
  })
  ws.on('close', () => clearInterval(timer))
  ws.on('error', (error) => console.error(`${name}: ${error.message}`))
}

console.log(`가상 참가자 ${total}명이 ${url} 에 접속합니다. 끝내려면 Ctrl+C`)
