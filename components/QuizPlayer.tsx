'use client'

import { useState } from 'react'
import { Countdown } from '@/components/Countdown'
import { Runner } from '@/components/Runner'
import { ZoneBadge, ZoneChange } from '@/components/ZonePicker'
import { QUIZ_QUESTIONS, choiceMark } from '@/lib/quiz'
import type { PlayerMessage, Team } from '@/lib/protocol'
import { useRemain } from '@/lib/useRemain'

type StateMessage = Extract<PlayerMessage, { t: 'state' }>
type QuizMessage = Extract<PlayerMessage, { t: 'quiz' }>

const OX_STYLE = [
  'bg-team0 text-chalk', // O
  'bg-team1 text-chalk', // X
]

/** 고른 보기들을 사람이 읽는 말로 */
const choiceLabel = (index: number, choices: readonly number[]) => {
  const question = QUIZ_QUESTIONS[index]
  return choices
    .map((choice) =>
      question.kind === 'ox' ? question.choices[choice] : `${choiceMark(choice)} ${question.choices[choice]}`,
    )
    .join(', ')
}

/** 고른 보기가 정답과 똑같은지. 복수 정답 문제는 모두 골라야 맞힌다 */
const sameSet = (picked: readonly number[], answer: readonly number[]) =>
  picked.length === answer.length && answer.every((choice) => picked.includes(choice))

/** 휴대폰 퀴즈 화면: 답 고르기, 정답 확인, 최종 순위 */
export function QuizPlayer({
  me,
  state,
  quiz,
  online,
  onAnswer,
  onZone,
}: {
  me: { id: number; name: string }
  state: StateMessage
  quiz: QuizMessage | null
  online: boolean
  onAnswer: (index: number, choices: number[]) => void
  onZone: (team: Team, leg: number) => void
}) {
  const left = useRemain(quiz?.remainMs ?? 0, quiz)
  // 빠르게 여러 번 눌러도 놓치지 않도록, 이번 문제에서 고른 것은 화면에서 먼저 기억한다
  const [local, setLocal] = useState<{ index: number; picks: number[] }>({ index: -1, picks: [] })
  const playing = state.phase === 'racing' && state.racing && quiz !== null
  const question = quiz ? QUIZ_QUESTIONS[quiz.index] : null
  const saved = quiz?.myChoices ?? []
  const picks = quiz && local.index === quiz.index ? local.picks : saved
  const correct = quiz?.answer != null && saved.length > 0 && sameSet(saved, quiz.answer)

  const pick = (choice: number) => {
    if (!quiz || !question) return
    const next = question.multi
      ? picks.includes(choice)
        ? picks.filter((c) => c !== choice)
        : [...picks, choice].sort((a, b) => a - b)
      : [choice]
    setLocal({ index: quiz.index, picks: next })
    onAnswer(quiz.index, next)
  }

  return (
    <main className="flex min-h-dvh flex-col items-center bg-sky select-none">
      {!online && (
        <p role="status" className="sticky top-0 z-10 w-full bg-ink py-2 text-center text-chalk">
          연결이 끊겼어요. 다시 연결하는 중
        </p>
      )}

      {playing && question ? (
        <div className="flex w-full max-w-md flex-1 flex-col gap-4 px-5 pt-6 pb-10">
          <div className="flex items-center justify-between font-display">
            <span className="text-2xl">
              문제 {quiz.index + 1} <span className="text-lg">/ {QUIZ_QUESTIONS.length}</span>
            </span>
            {quiz.stage === 'open' && (
              <span className="rounded-full bg-ink px-4 py-1 text-2xl text-chalk tabular-nums">
                {left}초
              </span>
            )}
          </div>
          <p className="text-xl leading-relaxed font-semibold">{question.text}</p>

          {quiz.stage === 'open' && (
            <>
              {question.kind === 'ox' ? (
                <div className="grid grid-cols-2 gap-4">
                  {question.choices.map((label, choice) => (
                    <button
                      key={label}
                      onClick={() => pick(choice)}
                      aria-pressed={picks.includes(choice)}
                      className={`aspect-square rounded-3xl font-display text-[7rem] leading-none active:scale-[0.97] ${OX_STYLE[choice]} ${
                        picks.length === 0 || picks.includes(choice) ? '' : 'opacity-35'
                      } ${picks.includes(choice) ? 'ring-8 ring-ink' : ''}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {question.multi && (
                    <p className="rounded-2xl bg-medal px-4 py-2 text-center text-lg font-bold">
                      여러 개 고를 수 있어요. 정답을 모두 골라야 맞아요!
                    </p>
                  )}
                  {question.choices.map((label, choice) => (
                    <button
                      key={label}
                      onClick={() => pick(choice)}
                      aria-pressed={picks.includes(choice)}
                      className={`flex min-h-18 items-center gap-3 rounded-2xl px-4 py-3 text-left text-xl font-semibold active:scale-[0.98] ${
                        picks.includes(choice) ? 'bg-ink text-chalk' : 'bg-chalk'
                      }`}
                    >
                      <span className="font-display text-3xl">{choiceMark(choice)}</span>
                      <span className="min-w-0 flex-1">{label}</span>
                      {question.multi && (
                        <span
                          aria-hidden
                          className={`flex size-9 shrink-0 items-center justify-center rounded-lg border-3 font-display text-2xl ${
                            picks.includes(choice) ? 'border-medal bg-medal text-ink' : 'border-ink/30'
                          }`}
                        >
                          {picks.includes(choice) ? '✓' : ''}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              <p className="text-center text-lg font-semibold">
                {picks.length === 0
                  ? '답을 골라 주세요'
                  : question.multi
                    ? `${picks.length}개 골랐어요. 시간 안에는 더 고르거나 뺄 수 있어요`
                    : '골랐어요. 시간 안에는 바꿀 수 있어요'}
              </p>
            </>
          )}

          {quiz.stage === 'closed' && (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
              <p className="font-display text-4xl">답을 마감했어요</p>
              <p className="text-xl font-semibold">
                {saved.length === 0 ? '답을 고르지 못했어요' : `내 답: ${choiceLabel(quiz.index, saved)}`}
              </p>
              <p className="text-lg">큰 화면에서 정답을 확인하세요</p>
            </div>
          )}

          {quiz.stage === 'reveal' && quiz.answer && (
            <div
              className={`flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl p-6 text-center ${
                correct ? 'bg-ok text-chalk' : 'bg-chalk'
              }`}
            >
              <p className="animate-pop font-display text-6xl">{correct ? '정답!' : '아쉬워요'}</p>
              <p className="text-xl font-semibold">
                정답: {choiceLabel(quiz.index, quiz.answer)}
                {quiz.answer.length > 1 && ' (모두)'}
              </p>
              {saved.length > 0 && !correct && (
                <p className="text-lg">내 답: {choiceLabel(quiz.index, saved)}</p>
              )}
              <p className="font-display text-2xl tabular-nums">지금까지 {quiz.score}문제 맞혔어요</p>
            </div>
          )}
        </div>
      ) : (
        <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
          <Runner id={me.id} className="size-36" />
          <p className="font-display text-4xl">{me.name}</p>
          {state.phase === 'lobby' && (
            <>
              <ZoneBadge team={state.team} leg={state.leg} />
              <p className="text-xl font-semibold">0/X 퀴즈를 곧 시작해요. 화면을 켜 두세요.</p>
              <ZoneChange team={state.team} leg={state.leg} onZone={onZone} />
            </>
          )}
          {state.phase === 'countdown' && (
            <>
              <p className="font-display text-3xl">퀴즈 시작!</p>
              <div className="text-[9rem]">
                <Countdown remainMs={state.remainMs} />
              </div>
            </>
          )}
          {state.phase === 'racing' && !state.racing && (
            <p className="text-xl font-semibold">잠시만 기다려 주세요.</p>
          )}
          {state.phase === 'results' && quiz && quiz.rank > 0 && (
            <>
              <p className="animate-pop font-display text-8xl leading-none tabular-nums">{quiz.rank}등</p>
              <p className="text-xl font-semibold tabular-nums">
                {quiz.total}명 중, {QUIZ_QUESTIONS.length}문제 가운데 {quiz.score}문제 맞혔어요
              </p>
            </>
          )}
          {state.phase === 'results' && (!quiz || quiz.rank === 0) && (
            <p className="text-xl font-semibold">퀴즈가 끝났어요. 다음 게임을 기다려 주세요.</p>
          )}
        </div>
      )}
    </main>
  )
}
