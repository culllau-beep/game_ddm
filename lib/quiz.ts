// 0/X 퀴즈 문제. 정답과 해설은 quizAnswers.ts에 따로 두어 참가자 화면에 실리지 않게 한다

export type QuizKind = 'ox' | 'choice'

export interface QuizQuestion {
  kind: QuizKind
  text: string
  // 0/X 문제는 ['O', 'X']
  choices: string[]
  // 여러 개를 고를 수 있는 문제. 정답을 모두 골라야 맞힌 것이다
  multi?: boolean
}

/** 문제마다 답을 고를 수 있는 시간(ms) */
export const QUIZ_TIME: Record<QuizKind, number> = { ox: 15_000, choice: 30_000 }

const OX = ['O', 'X']

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    kind: 'ox',
    text: '2027년 교제의 방향은 내적으로 성도를 기쁘게, 외적으로 만민을 기쁘게 하는 것이다.',
    choices: OX,
  },
  {
    kind: 'ox',
    text: '교구와 구역의 공식 연락은 카카오톡으로만 진행한다.',
    choices: OX,
  },
  {
    kind: 'ox',
    text: '새로 나온 성도는 교제 시간에 가장 먼저 간증하도록 하는 것이 좋다.',
    choices: OX,
  },
  {
    kind: 'ox',
    text: '교제 모임에 참석한 새 식구는 반드시 익일 전화, 카카오톡, 문자메시지 등을 통해 교제해야 한다.',
    choices: OX,
  },
  {
    kind: 'choice',
    text: '2027년 동대문교회의 전체 성도 배가 목표 인원은?',
    choices: ['700명', '720명', '760명'],
  },
  {
    kind: 'choice',
    text: '임원 매뉴얼에 명시된 매월 구역별 전도 목표는?',
    choices: ['1개 구역 3명 전도', '1개 구역 2명 전도', '1개 구역 1명 전도'],
  },
  {
    kind: 'choice',
    text: '새롭게 구원받은 성도를 연결해야 하는 교육 과정은?',
    choices: ['베다니학교', '갈릴리학교', '예루살렘학교'],
  },
  {
    kind: 'choice',
    text: '다음 중 심방의 목적으로 옳은 것은? (복수 정답)',
    choices: ['사귀고자 함이다.', '신앙 생활하는 법을 가르쳐주기 위함이다.', '돕고자 함이다.'],
    multi: true,
  },
  {
    kind: 'choice',
    text: '다음 중 임원 매뉴얼에 기록된 심방 순서로 옳은 것은?',
    choices: [
      '찬양 → 기도 → 권면 및 말씀(전도인) → 간증 → 찬양 → 기도',
      '찬양 → 기도 → 간증 → 권면 및 말씀(전도인) → 찬양 → 기도',
      '찬양 → 기도 → 간증 → 권면 및 말씀(전도인) → 기도 → 찬양',
    ],
  },
  {
    kind: 'choice',
    text: '임원 매뉴얼에서는 심방 시 일반적인 설교보다 무엇이 최고의 특효약이라고 설명하는가?',
    choices: ['오랜 시간의 교제', '많은 성도의 참석', '그 문제를 경험한 사람의 간증'],
  },
]

/** 보기 번호 표시: ① ② ③ ④ */
export const choiceMark = (i: number) => String.fromCharCode(0x2460 + i)
