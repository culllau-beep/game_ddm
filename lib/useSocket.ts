'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientMessage } from './protocol'

// 서버가 5초마다 신호를 보내므로 이보다 오래 조용하면 끊긴 것으로 본다
const SILENCE_MS = 13_000
const RETRY_MS = 1000

/** 끊기면 알아서 다시 붙는 웹소켓 */
export function useSocket<T extends { t: string }>(handlers: {
  onOpen: (send: (message: ClientMessage) => boolean) => void
  onMessage: (message: T) => void
}) {
  const [online, setOnline] = useState(false)
  const socket = useRef<WebSocket | null>(null)
  const latest = useRef(handlers)

  useEffect(() => {
    latest.current = handlers
  })

  const send = useCallback((message: ClientMessage) => {
    if (socket.current?.readyState !== WebSocket.OPEN) return false
    socket.current.send(JSON.stringify(message))
    return true
  }, [])

  useEffect(() => {
    let stopped = false
    let lastHeard = 0
    let retry: ReturnType<typeof setTimeout> | undefined

    const drop = () => {
      const ws = socket.current
      if (!ws) return
      socket.current = null
      ws.onopen = ws.onmessage = ws.onclose = null
      ws.close()
      setOnline(false)
    }

    const connect = () => {
      if (stopped) return
      clearTimeout(retry)
      drop()
      const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
      const ws = new WebSocket(`${protocol}://${location.host}/ws`)
      socket.current = ws
      lastHeard = Date.now()
      ws.onopen = () => {
        lastHeard = Date.now()
        setOnline(true)
        latest.current.onOpen(send)
      }
      ws.onmessage = (event) => {
        lastHeard = Date.now()
        latest.current.onMessage(JSON.parse(event.data))
      }
      ws.onclose = () => {
        drop()
        // 100명이 한꺼번에 몰려 재접속하지 않도록 시점을 흩뜨린다
        retry = setTimeout(connect, RETRY_MS * (0.5 + Math.random()))
      }
    }

    const watchdog = setInterval(() => {
      if (socket.current && Date.now() - lastHeard > SILENCE_MS) connect()
    }, 2000)

    // 화면을 껐다 켠 휴대폰은 기다리지 않고 바로 다시 연결한다
    const wake = () => {
      if (document.visibilityState !== 'visible') return
      if (!socket.current || Date.now() - lastHeard > 6000) connect()
    }

    connect()
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      stopped = true
      clearTimeout(retry)
      clearInterval(watchdog)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
      drop()
    }
  }, [send])

  return { online, send }
}
