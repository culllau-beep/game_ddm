// 0/X 퀴즈 정답과 해설. 서버와 관리자 화면만 불러온다

export type QuizExplain =
  | { kind: 'quote'; lines: string[] }
  | { kind: 'list'; lines: string[] }
  // 막대그래프: [항목, 인원, 강조 여부]
  | { kind: 'chart'; rows: [label: string, value: number, highlight: boolean][] }

export interface QuizAnswer {
  // 정답 보기 번호. 0/X 문제는 0이 O, 1이 X. 복수 정답 문제는 모두 골라야 맞힌다
  answer: number[]
  source: string
  explain: QuizExplain
}

/** 고른 보기가 정답과 똑같은지. 복수 정답 문제에서 일부만 고르면 틀린 것이다 */
export const isCorrect = (picked: readonly number[], answer: readonly number[]) =>
  picked.length === answer.length && answer.every((choice) => picked.includes(choice))

export const QUIZ_ANSWERS: QuizAnswer[] = [
  {
    answer: [0],
    source: '인용 문구 — 임원 매뉴얼',
    explain: {
      kind: 'quote',
      lines: [
        '1. 내적으로 – 성도를 기쁘게 (사랑과 협력, 질적성장)',
        '2. 외적으로 – 만민을 기쁘게 (전도와 선교, 양적성장)',
      ],
    },
  },
  {
    answer: [1],
    source: '인용 문구 — 전도계획',
    explain: {
      kind: 'quote',
      lines: [
        '모든 교구·구역별 공식 카카오톡 대화방을 개설·운영하되, 문자메시지와 전화를 병행하는 삼겹줄 비상연락망을 활용합니다.',
      ],
    },
  },
  {
    answer: [1],
    source: '인용 문구 — 임원 매뉴얼',
    explain: {
      kind: 'quote',
      lines: [
        '새로 나온 성도를 먼저 간증시키거나 소개하지 않도록 주의. 기존 성도들의 간증 후 교제 중간이나 후반부에 부탁하는 것이 예의.',
      ],
    },
  },
  {
    answer: [0],
    source: '해설 — 임원 매뉴얼 5페이지, 교제 인도하는 방법 (3. 교제 후)',
    explain: { kind: 'quote', lines: ['새 식구는 익일 반드시 전화/카톡/문자로 교제합니다.'] },
  },
  {
    answer: [2],
    source: '인용 내용 — 전도계획, 회별 배가 목표',
    explain: {
      kind: 'chart',
      rows: [
        ['2026년 현재', 380, false],
        ['2027년 전도 목표', 380, false],
        ['2027년 최종 목표', 760, true],
      ],
    },
  },
  {
    answer: [2],
    source: '인용 문구 — 임원 매뉴얼',
    explain: {
      kind: 'quote',
      lines: ['매월 1개 구역 1명 전도를 목표로 협력하며, 복음이 전파되는 것엔 나도 동참합니다.'],
    },
  },
  {
    answer: [1],
    source: '인용 문구 — 임원 매뉴얼',
    explain: {
      kind: 'quote',
      lines: ['새신자는 바로 갈릴리학교에 등록하도록 구역임원들이 직접 안내합니다.'],
    },
  },
  {
    answer: [0, 1, 2],
    source: '해설 — 임원 매뉴얼, 심방의 5가지 목적',
    explain: {
      kind: 'list',
      lines: [
        '사귀고자 함이다. (사도행전 9:26)',
        '교제하기 위함이다. (사도행전 9:27)',
        '신앙 생활하는 법을 가르쳐주기 위함이다. (사도행전 9:28)',
        '전도를 권장하기 위함이다. (사도행전 9:29)',
        '돕고자 함이다. (갈라디아서 6:10)',
      ],
    },
  },
  {
    answer: [1],
    source: '인용 문구 — 임원 매뉴얼, 심방의 방법',
    explain: { kind: 'quote', lines: ['찬양 → 기도 → 간증 → 권면 및 말씀(전도인) → 찬양 → 기도'] },
  },
  {
    answer: [2],
    source: '인용 문구 — 임원 매뉴얼, 심방의 방법',
    explain: {
      kind: 'quote',
      lines: ['일인의 일반적인 설교보다는 그 문제의 경험자의 간증이 최고의 특효약입니다.'],
    },
  },
]
