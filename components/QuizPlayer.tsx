'use client'

import { Countdown } from '@/components/Countdown'
import { Runner } from '@/components/Runner'
import { QUIZ_QUESTIONS, choiceMark } from '@/lib/quiz'
import type { PlayerMessage } from '@/lib/protocol'
import { useRemain } from '@/lib/useRemain'

type StateMessage = Extract<PlayerMessage, { t: 'state' }>
type QuizMessage = Extract<PlayerMessage, { t: 'quiz' }>

const OX_STYLE = [
  'bg-team0 text-chalk', // O
  'bg-team1 text-chalk', // X
]

/** 고른 보기를 사람이 읽는 말로 */
const choiceLabel = (index: number, choice: number) => {
  const question = QUIZ_QUESTIONS[index]
  return question.kind === 'ox' ? question.choices[choice] : `${choiceMark(choice)} ${question.choices[choice]}`
}

/** 휴대폰 퀴즈 화면: 답 고르기, 정답 확인, 최종 순위 */
export function QuizPlayer({
  me,
  state,
  quiz,
  online,
  onAnswer,
}: {
  me: { id: number; name: string }
  state: StateMessage
  quiz: QuizMessage | null
  online: boolean
  onAnswer: (index: number, choice: number) => void
}) {
  const left = useRemain(quiz?.remainMs ?? 0, quiz)
  const playing = state.phase === 'racing' && state.racing && quiz !== null
  const question = quiz ? QUIZ_QUESTIONS[quiz.index] : null
  const picked = quiz?.myChoice ?? null
  const correct = quiz?.answer != null && picked !== null && quiz.answer.includes(picked)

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
                      onClick={() => onAnswer(quiz.index, choice)}
                      aria-pressed={picked === choice}
                      className={`aspect-square rounded-3xl font-display text-[7rem] leading-none active:scale-[0.97] ${OX_STYLE[choice]} ${
                        picked === null || picked === choice ? '' : 'opacity-35'
                      } ${picked === choice ? 'ring-8 ring-ink' : ''}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {question.choices.map((label, choice) => (
                    <button
                      key={label}
                      onClick={() => onAnswer(quiz.index, choice)}
                      aria-pressed={picked === choice}
                      className={`flex min-h-18 items-center gap-3 rounded-2xl px-4 py-3 text-left text-xl font-semibold active:scale-[0.98] ${
                        picked === choice ? 'bg-ink text-chalk' : 'bg-chalk'
                      }`}
                    >
                      <span className="font-display text-3xl">{choiceMark(choice)}</span>
                      <span className="min-w-0 flex-1">{label}</span>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-center text-lg font-semibold">
                {picked === null ? '답을 골라 주세요' : '골랐어요. 시간 안에는 바꿀 수 있어요'}
              </p>
            </>
          )}

          {quiz.stage === 'closed' && (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
              <p className="font-display text-4xl">답을 마감했어요</p>
              <p className="text-xl font-semibold">
                {picked === null ? '답을 고르지 못했어요' : `내 답: ${choiceLabel(quiz.index, picked)}`}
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
                정답: {quiz.answer.map((choice) => choiceLabel(quiz.index, choice)).join(', ')}
              </p>
              {picked !== null && !correct && (
                <p className="text-lg">내 답: {choiceLabel(quiz.index, picked)}</p>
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
            <p className="text-xl font-semibold">0/X 퀴즈를 곧 시작해요. 화면을 켜 두세요.</p>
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
