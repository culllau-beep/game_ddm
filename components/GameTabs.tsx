'use client'

import { TOOLS } from '@/components/HostTools'
import type { Tool } from '@/components/HostTools'
import { MODES } from '@/lib/protocol'
import type { ClientMessage, Mode } from '@/lib/protocol'

type Props = {
  mode: Mode
  tool: Tool | null
  onTool: (tool: Tool | null) => void
  send: (message: ClientMessage) => void
}

const tabClass = (active: boolean) =>
  `flex h-12 shrink-0 items-center gap-2 rounded-xl px-4 font-display text-2xl ${
    active ? 'bg-medal text-ink' : 'text-chalk hover:bg-chalk/15'
  }`

/**
 * 대기 화면 위쪽의 게임 순서. 눌러서 다른 게임으로 넘어간다.
 * 오른쪽 도구(만보기·몸으로 말해요·타이머)는 관리자 화면에서만 바뀌고 휴대폰 화면은 그대로다
 */
export function GameTabs({ mode, tool, onTool, send }: Props) {
  const pickMode = (next: Mode) => {
    onTool(null)
    if (next !== mode) send({ t: 'mode', mode: next })
  }

  return (
    <nav aria-label="게임 순서" className="flex shrink-0 gap-2 overflow-x-auto bg-ink px-6 py-3">
      {MODES.map((item, i) => {
        const active = !tool && item.mode === mode
        return (
          <button
            key={item.mode}
            onClick={() => pickMode(item.mode)}
            aria-current={active ? 'step' : undefined}
            className={tabClass(active)}
          >
            <span className="tabular-nums opacity-70">{i + 1}</span>
            {item.label}
          </button>
        )
      })}
      <span className="mx-2 w-px shrink-0 self-stretch bg-chalk/25" aria-hidden />
      {TOOLS.map((item) => (
        <button
          key={item.tool}
          onClick={() => onTool(item.tool)}
          aria-current={tool === item.tool ? 'page' : undefined}
          className={tabClass(tool === item.tool)}
        >
          {item.label}
        </button>
      ))}
    </nav>
  )
}
