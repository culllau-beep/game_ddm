'use client'

import { MODES } from '@/lib/protocol'
import type { ClientMessage, Mode } from '@/lib/protocol'

/** 대기 화면 위쪽의 게임 순서. 눌러서 다른 게임으로 넘어간다 */
export function GameTabs({ mode, send }: { mode: Mode; send: (message: ClientMessage) => void }) {
  return (
    <nav aria-label="게임 순서" className="flex shrink-0 gap-2 bg-ink px-8 py-3">
      {MODES.map((item, i) => (
        <button
          key={item.mode}
          onClick={() => item.mode !== mode && send({ t: 'mode', mode: item.mode })}
          aria-current={item.mode === mode ? 'step' : undefined}
          className={`flex h-12 items-center gap-2 rounded-xl px-5 font-display text-2xl ${
            item.mode === mode ? 'bg-medal text-ink' : 'text-chalk hover:bg-chalk/15'
          }`}
        >
          <span className="tabular-nums opacity-70">{i + 1}</span>
          {item.label}
        </button>
      ))}
    </nav>
  )
}
