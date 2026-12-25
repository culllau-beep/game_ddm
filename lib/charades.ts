/** 몸으로 말해요 제시어. 줄바꿈(\n)은 큰 화면에서 줄이 나뉘는 자리 */
export type CharadesRound = {
  title: string
  subtitle: string
  words: string[]
}

export const CHARADES: CharadesRound[] = [
  {
    title: 'ROUND 1',
    subtitle: '성경 퀴즈 5문제 (수식어구+인물)',
    words: [
      '뽕나무 올라가다\n미끄러진 삭개오',
      '방주에서 동물\n배설물 치우는\n노아',
      '홍해 건너다\n신발 벗겨진\n이스라엘 백성',
      '만나 줍다가\n허리 삐끗한\n이스라엘 백성',
      '에덴동산에서\n쫓겨나 슬퍼하는\n아담',
    ],
  },
  {
    title: 'ROUND 2',
    subtitle: '속담 5문제',
    words: [
      '도둑이 제 발 저리다',
      '고래 싸움에\n새우 등 터진다',
      '소 잃고 외양간 고친다',
      '마른하늘에 날벼락',
      '우물 안 개구리',
    ],
  },
]
