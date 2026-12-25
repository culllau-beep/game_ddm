'use client'

import { Countdown } from '@/components/Countdown'
import { JoinQr, joinUrlFor } from '@/components/JoinQr'
import { Runner } from '@/components/Runner'
import { ZoneRoster } from '@/components/ZoneRoster'
import { TEAMS, zoneName } from '@/lib/protocol'
import type { ClientMessage, HostMessage, RosterEntry, ZoneScore } from '@/lib/protocol'
import { QUIZ_QUESTIONS, choiceMark } from '@/lib/quiz'
import { QUIZ_ANSWERS } from '@/lib/quizAnswers'
import type { QuizExplain } from '@/lib/quizAnswers'
import { playTick } from '@/lib/sound'
import { useRemain } from '@/lib/useRemain'

type HostState = Extract<HostMessage, { t: 'host' }>
type QuizTick = Extract<HostMessage, { t: 'quizTick' }>
type Send = (message: ClientMessage) => void

const TEAM_BG = ['bg-team0', 'bg-team1']
const TEAM_TEXT = ['text-team0', 'text-team1']
const OX_BG = ['bg-team0', 'bg-team1']
const OX_COUNT = QUIZ_QUESTIONS.filter((q) => q.kind === 'ox').length
// 퀴즈 문제를 낸 자료. 대기 화면 QR 코드 아래에 보여 준다
const QUIZ_SOURCES = ['2027년도 동대문교회 전도계획', '27년 서울동대문교회 임원 메뉴얼']

const seconds = (ms: number) => (ms / 1000).toFixed(1)
const zoneOf = (p: RosterEntry | undefined) =>
  p && p.team !== null && p.leg !== null ? zoneName(p.team, p.leg) : ''

/** 퀴즈 대기 화면 */
export function QuizLobby({ host, send }: { host: HostState; send: Send }) {
  const url = joinUrlFor(host.joinUrl)
  const online = host.players.filter((p) => p.online)

  const clear = () => {
    if (confirm('참가자를 모두 내보낼까요? 다시 입장해야 합니다.')) send({ t: 'clear' })
  }

  return (
    <main className="grid min-h-0 flex-1 grid-cols-1 gap-10 overflow-y-auto p-8 lg:grid-cols-[minmax(300px,28vw)_1fr] lg:overflow-hidden">
      <section className="flex min-h-0 flex-col gap-4">
        <h1 className="font-display text-5xl xl:text-6xl">동대문 운동회</h1>
        <JoinQr url={url} className="max-h-[56vh] min-h-0 w-full max-w-md shrink self-start rounded-3xl object-contain object-left" />
        <p className="text-xl font-semibold">휴대폰 카메라로 찍고 이름과 구역을 고르면 입장돼요</p>
        <p className="font-mono text-lg break-all">{url}</p>
        <div className="rounded-3xl bg-chalk/60 px-6 py-5">
          <h2 className="font-display text-3xl">자료</h2>
          <ul className="mt-2 flex flex-col gap-1 text-2xl font-semibold">
            {QUIZ_SOURCES.map((source) => (
              <li key={source}>- {source}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex min-h-0 flex-col gap-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-5xl">
            0/X 퀴즈 <span className="text-3xl tabular-nums">참가자 {online.length}명</span>
          </h2>
          {host.players.length > 0 && (
            <button onClick={clear} className="text-lg underline underline-offset-4">
              모두 내보내기
            </button>
          )}
        </div>
        <p className="text-xl">
          모두 {QUIZ_QUESTIONS.length}문제예요. 1~{OX_COUNT}번은 0/X, {OX_COUNT + 1}~
          {QUIZ_QUESTIONS.length}번은 보기 중에 골라요. 많이 맞힌 사람과 구역에 상을 드려요.
        </p>

        {host.players.length === 0 ? (
          <p className="flex-1 text-xl">아직 아무도 없어요. 이 화면을 크게 띄워 QR 코드를 보여 주세요.</p>
        ) : (
          <ZoneRoster players={host.players} send={send} />
        )}

        <button
          disabled={online.length === 0}
          onClick={() => send({ t: 'start' })}
          className="h-20 rounded-2xl bg-flag font-display text-4xl text-chalk disabled:opacity-50"
        >
          퀴즈 시작
        </button>
      </section>
    </main>
  )
}

/** 정답 아래에 보여 주는 해설 */
function Explain({ source, explain }: { source: string; explain: QuizExplain }) {
  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-chalk p-6">
      <h3 className="font-display text-3xl">{source}</h3>
      {explain.kind === 'quote' && (
        <blockquote className="border-l-8 border-ink/20 pl-5 text-2xl leading-relaxed">
          {explain.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </blockquote>
      )}
      {explain.kind === 'list' && (
        <ul className="flex list-disc flex-col gap-2 pl-8 text-2xl leading-snug">
          {explain.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {explain.kind === 'chart' && (
        <div className="flex flex-col gap-4">
          {explain.rows.map(([label, value, highlight]) => {
            const most = Math.max(...explain.rows.map((row) => row[1]))
            return (
              <div key={label}>
                <div className="flex justify-between text-2xl">
                  <span>{label}</span>
                  <span className="font-display tabular-nums">{value}명</span>
                </div>
                <div className="mt-1 h-5 overflow-hidden rounded-full bg-ink/10">
                  <div
                    className={`h-full rounded-full ${highlight ? 'bg-ok' : 'bg-ink/55'}`}
                    style={{ width: `${(value / most) * 100}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** 문제 화면: 문제와 보기, 정답 공개 뒤에는 고른 사람 수와 해설 */
export function QuizRace({ host, quiz, send }: { host: HostState; quiz: QuizTick | null; send: Send }) {
  const index = quiz?.index ?? 0
  const question = QUIZ_QUESTIONS[index]
  const solution = QUIZ_ANSWERS[index]
  const stage = quiz?.stage ?? 'open'
  const revealed = stage === 'reveal' && host.phase === 'racing'
  const left = useRemain(quiz?.remainMs ?? 0, quiz?.remainMs)
  const last = index + 1 >= QUIZ_QUESTIONS.length
  const counts = quiz?.counts ?? question.choices.map(() => 0)

  return (
    <main className="relative flex min-h-0 flex-1 flex-col gap-5 overflow-hidden p-8">
      <header className="flex items-center gap-5">
        <span className="rounded-full bg-ink px-6 py-2 font-display text-4xl text-chalk tabular-nums">
          문제 {index + 1} / {QUIZ_QUESTIONS.length}
        </span>
        <span className="rounded-full bg-chalk px-5 py-2 font-display text-2xl">
          {question.kind === 'ox' ? '0/X' : question.multi ? '복수 선택 · 모두 골라야 정답' : '보기 고르기'}
        </span>
        <span className="flex-1" />
        <span className="text-2xl font-semibold tabular-nums">
          {quiz?.answered ?? 0} / {quiz?.players ?? 0}명 응답
        </span>
        {stage === 'open' && host.phase === 'racing' && (
          <span
            className={`flex size-24 items-center justify-center rounded-full font-display text-6xl tabular-nums ${
              left <= 5 ? 'bg-flag text-chalk' : 'bg-chalk'
            }`}
          >
            {left}
          </span>
        )}
        {stage === 'closed' && <span className="font-display text-3xl">답 마감</span>}
      </header>

      <h1 className="font-display text-5xl leading-tight xl:text-6xl">{question.text}</h1>

      <div className={`grid min-h-0 flex-1 gap-8 ${revealed ? 'grid-cols-[1fr_minmax(0,0.9fr)]' : 'grid-cols-1'}`}>
        <div className={question.kind === 'ox' ? 'grid grid-cols-2 gap-8' : 'flex flex-col justify-center gap-4'}>
          {question.choices.map((label, choice) => {
            const correct = solution.answer.includes(choice)
            const dim = revealed && !correct
            if (question.kind === 'ox') {
              return (
                <div
                  key={label}
                  className={`relative flex flex-col items-center justify-center rounded-[3rem] text-chalk transition-opacity ${
                    revealed && correct ? 'bg-ok ring-12 ring-medal' : OX_BG[choice]
                  } ${dim ? 'opacity-30' : ''}`}
                >
                  <span className="font-display text-[min(30vh,16rem)] leading-none">{label}</span>
                  {revealed && (
                    <span className="font-display text-4xl tabular-nums">{counts[choice]}명</span>
                  )}
                  {revealed && correct && (
                    <span className="absolute top-5 left-6 rounded-full bg-medal px-5 py-1 font-display text-3xl text-ink">
                      정답
                    </span>
                  )}
                </div>
              )
            }
            return (
              <div
                key={label}
                className={`flex items-center gap-5 rounded-3xl px-6 py-5 transition-opacity ${
                  revealed && correct ? 'bg-ok text-chalk ring-8 ring-medal' : 'bg-chalk'
                } ${dim ? 'opacity-35' : ''}`}
              >
                <span className="font-display text-5xl">{choiceMark(choice)}</span>
                <span className="min-w-0 flex-1 text-3xl font-semibold xl:text-4xl">{label}</span>
                {revealed && (
                  <span className="font-display text-3xl tabular-nums">{counts[choice]}명</span>
                )}
              </div>
            )
          })}
        </div>
        {revealed && (
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
            <p className="rounded-3xl bg-ok px-6 py-4 font-display text-3xl text-chalk tabular-nums">
              {solution.answer.length > 1 ? '정답을 모두 고른 사람' : '맞힌 사람'} {quiz?.correct ?? 0}명
              <span className="text-2xl"> / {quiz?.answered ?? 0}명</span>
            </p>
            <Explain source={solution.source} explain={solution.explain} />
          </div>
        )}
      </div>

      <footer className="flex items-center justify-end gap-4">
        <button
          onClick={() => {
            if (confirm('퀴즈를 여기서 끝내고 결과를 볼까요?')) send({ t: 'end' })
          }}
          disabled={host.phase !== 'racing'}
          className="mr-auto text-lg underline underline-offset-4 disabled:opacity-40"
        >
          퀴즈 끝내기
        </button>
        {stage === 'reveal' ? (
          <button
            onClick={() => send({ t: 'quizNext' })}
            disabled={host.phase !== 'racing'}
            className="h-18 rounded-2xl bg-flag px-12 font-display text-3xl text-chalk disabled:opacity-50"
          >
            {last ? '결과 보기' : '다음 문제'}
          </button>
        ) : (
          <button
            onClick={() => send({ t: 'quizReveal' })}
            disabled={host.phase !== 'racing'}
            className={`h-18 rounded-2xl px-12 font-display text-3xl text-chalk disabled:opacity-50 ${
              stage === 'closed' ? 'animate-pulse bg-ok' : 'bg-ink'
            }`}
          >
            정답 공개
          </button>
        )}
      </footer>

      {host.phase === 'countdown' && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink/55 text-[40vh] text-chalk">
          <Countdown remainMs={host.remainMs} onTick={playTick} />
        </div>
      )}
    </main>
  )
}

// 구역 시상대 배치: 왼쪽부터 2등, 1등, 3등
const PODIUM = [
  { rank: 2, height: 'h-[70%]', color: 'bg-[#d5dce6]' },
  { rank: 1, height: 'h-[88%]', color: 'bg-medal' },
  { rank: 3, height: 'h-[56%]', color: 'bg-[#e0a070]' },
]

function ZonePodium({ zones }: { zones: ZoneScore[] }) {
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3" aria-label="구역 시상대">
      <h2 className="font-display text-4xl">구역 시상</h2>
      <div className="flex min-h-80 flex-1 items-end gap-3">
        {PODIUM.map(({ rank, height, color }) => {
          const zone = zones[rank - 1]
          return (
            <div key={rank} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
              {zone && (
                <div className={`flex w-full ${height} min-h-56 flex-col items-center gap-2 rounded-t-3xl px-2 pt-5 ${color}`}>
                  <span className="font-display text-6xl">{rank}</span>
                  <span className={`rounded-full px-4 py-1 font-display text-4xl text-chalk ${TEAM_BG[zone[0]]}`}>
                    {zoneName(zone[0], zone[1])}
                  </span>
                  <span className="text-xl font-semibold">{TEAMS[zone[0]]}</span>
                  <span className="text-lg tabular-nums">
                    평균 {zone[2]}문제 · {zone[3]}명
                  </span>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** 퀴즈 결과: 개인 1~5등과 구역 1~3등 */
export function QuizResults({ host, quiz, send }: { host: HostState; quiz: QuizTick | null; send: Send }) {
  const players = new Map(host.players.map((p) => [p.id, p]))
  const top = (quiz?.ranking ?? []).slice(0, 5)

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-6 p-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-display text-5xl">퀴즈 결과</h1>
        <div className="flex gap-3">
          <button
            onClick={() => send({ t: 'lobby' })}
            className="h-14 rounded-xl bg-chalk/60 px-8 font-display text-2xl"
          >
            퀴즈 다시 하기
          </button>
          <button
            onClick={() => send({ t: 'mode', mode: 'race' })}
            className="h-14 rounded-xl bg-flag px-8 font-display text-2xl text-chalk"
          >
            달리기로 넘어가기
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-8 lg:grid-cols-[1fr_minmax(0,1fr)]">
        <section className="flex min-h-0 flex-col gap-3 rounded-3xl bg-chalk p-6">
          <h2 className="font-display text-4xl">개인 순위</h2>
          <ol className="flex flex-col gap-3">
            {top.length === 0 && <li className="text-xl">참가한 사람이 없어요.</li>}
            {top.map(([id, score, time], i) => {
              const p = players.get(id)
              return (
                <li
                  key={id}
                  className={`flex items-center gap-4 rounded-2xl px-4 py-2 ${i === 0 ? 'bg-medal' : 'bg-ink/5'}`}
                >
                  <span className="w-14 font-display text-5xl tabular-nums">{i + 1}</span>
                  <Runner id={id} className="size-14 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-4xl">{p?.name}</span>
                    <span className={`text-xl font-semibold ${p?.team != null ? TEAM_TEXT[p.team] : ''}`}>
                      {zoneOf(p)}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-4xl tabular-nums">{score}문제</span>
                    <span className="text-lg tabular-nums">{seconds(time)}초</span>
                  </span>
                </li>
              )
            })}
          </ol>
          <p className="mt-auto text-base">맞힌 수가 같으면 맞힌 문제를 더 빨리 고른 사람이 앞서요.</p>
        </section>

        <div className="flex min-h-0 flex-col gap-3 rounded-3xl bg-chalk/40 p-6">
          <ZonePodium zones={quiz?.zones ?? []} />
          <p className="text-base">구역 순위는 구역 사람들이 맞힌 수의 평균으로 정해요.</p>
        </div>
      </div>
    </main>
  )
}
