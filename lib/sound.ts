// 관리자 화면 효과음. 음원 파일 없이 브라우저에서 바로 만들어 낸다.
let audio: AudioContext | null = null

/** 브라우저 정책상 화면을 누른 순간에 한 번 켜 두어야 소리가 난다 */
export function unlockSound() {
  audio ??= new AudioContext()
  void audio.resume()
}

function note(frequency: number, delay: number, length: number, type: OscillatorType = 'square') {
  if (!audio) return
  const at = audio.currentTime + delay
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = type
  osc.frequency.value = frequency
  gain.gain.setValueAtTime(0.14, at)
  gain.gain.exponentialRampToValueAtTime(0.001, at + length)
  osc.connect(gain).connect(audio.destination)
  osc.start(at)
  osc.stop(at + length)
}

export const playTick = () => note(440, 0, 0.2)

/** 추첨 번호가 돌아갈 때 나는 짧은 소리 */
export const playClick = () => note(660, 0, 0.04, 'triangle')

export const playGo = () => note(880, 0, 0.7)

export const playFinish = () => {
  note(784, 0, 0.15, 'triangle')
  note(1175, 0.1, 0.3, 'triangle')
}

export const playFanfare = () => {
  const melody = [523, 659, 784, 1047]
  melody.forEach((f, i) => note(f, i * 0.14, i === 3 ? 0.9 : 0.2))
}
