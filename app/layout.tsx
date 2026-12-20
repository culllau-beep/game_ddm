import type { Metadata, Viewport } from 'next'
import { Jua } from 'next/font/google'
import type { ReactNode } from 'react'
import './globals.css'

const jua = Jua({ weight: '400', subsets: ['latin'], variable: '--font-jua' })

export const metadata: Metadata = {
  title: '다다다 운동회',
  description: '휴대폰을 두드려 달리는 단체 달리기 게임',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#7cc6ec',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={jua.variable}>
      <body>{children}</body>
    </html>
  )
}
