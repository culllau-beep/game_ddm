'use client'

import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

/** 참가자에게 보여 줄 주소. localhost는 휴대폰에서 열리지 않으므로 서버가 알려준 주소로 바꾼다 */
export function joinUrlFor(serverJoinUrl: string | null) {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname)
  return (local && serverJoinUrl) || location.origin
}

export function JoinQr({ url, className }: { url: string; className?: string }) {
  const [qr, setQr] = useState('')

  useEffect(() => {
    void QRCode.toDataURL(url, {
      width: 720,
      margin: 2,
      color: { dark: '#1c2742', light: '#fffdf8' },
    }).then(setQr)
  }, [url])

  if (!qr) return null
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={qr} alt={`참가 주소 ${url} QR 코드`} className={className} />
}
