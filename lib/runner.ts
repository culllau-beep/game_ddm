const INK = '#1c2742'
const CHALK = '#fffdf8'

/** 번호마다 서로 잘 구분되는 몸 색을 준다 */
export function runnerColor(id: number) {
  return `hsl(${Math.round((id * 137.5) % 360)} 78% ${id % 2 ? 62 : 72}%)`
}

/** 머리띠를 두른 콩 모양 선수. (x, y)는 발이 닿는 지점, s는 키 */
export function drawRunner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  id: number,
  stride: number,
  moving: boolean,
  color = runnerColor(id),
) {
  const swing = moving ? Math.sin(stride) : 0.35
  const lift = moving ? Math.cos(stride) : 0
  const bob = moving ? Math.abs(Math.sin(stride)) * 0.07 * s : 0
  const top = y - bob

  ctx.lineCap = 'round'
  ctx.strokeStyle = INK
  ctx.lineWidth = Math.max(1.5, s * 0.075)
  for (const side of [1, -1]) {
    const footX = x + swing * side * 0.24 * s
    const footY = y - Math.max(0, lift * side) * 0.12 * s
    ctx.beginPath()
    ctx.moveTo(x, top - 0.28 * s)
    ctx.lineTo(footX, footY)
    ctx.lineTo(footX + 0.08 * s, footY)
    ctx.stroke()
  }

  // 바람에 날리는 머리띠 끈
  const flutter = moving ? Math.sin(stride * 1.7) * 0.06 * s : 0.08 * s
  ctx.strokeStyle = CHALK
  ctx.lineWidth = Math.max(1.5, s * 0.08)
  ctx.beginPath()
  ctx.moveTo(x - 0.22 * s, top - 0.74 * s)
  ctx.lineTo(x - 0.46 * s, top - 0.72 * s + flutter)
  ctx.stroke()

  // 몸통과 머리띠
  ctx.fillStyle = color
  ctx.strokeStyle = INK
  ctx.lineWidth = Math.max(1, s * 0.045)
  ctx.beginPath()
  ctx.ellipse(x, top - 0.6 * s, 0.26 * s, 0.37 * s, 0.1, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = CHALK
  ctx.fillRect(x - 0.4 * s, top - 0.8 * s, 0.8 * s, 0.11 * s)
  ctx.restore()

  ctx.fillStyle = INK
  for (const eye of [0.06, 0.18]) {
    ctx.beginPath()
    ctx.arc(x + eye * s, top - 0.59 * s, Math.max(0.8, 0.03 * s), 0, Math.PI * 2)
    ctx.fill()
  }

  // 앞뒤로 흔드는 팔
  ctx.lineWidth = Math.max(1.5, s * 0.07)
  ctx.beginPath()
  ctx.moveTo(x - 0.04 * s, top - 0.46 * s)
  ctx.lineTo(x - swing * 0.24 * s, top - 0.34 * s)
  ctx.stroke()
}

/** 화면 배율에 맞춰 캔버스 해상도를 잡고 CSS 픽셀 단위로 그리게 한다 */
export function fitCanvas(canvas: HTMLCanvasElement) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  const pixelWidth = Math.round(width * ratio)
  const pixelHeight = Math.round(height * ratio)
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth
    canvas.height = pixelHeight
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height)
  return { ctx, width, height }
}
