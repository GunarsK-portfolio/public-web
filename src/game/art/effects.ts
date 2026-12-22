import { penOn, Px } from './px'

type Stop = [offset: number, colour: string]

// A torch flame, leaning left at -1, upright at 0, right at 1
export const flame = (lean: number) =>
  new Px(7, 11)
    .ellipse(3.5, 7.5, lean ? 3 : 2.6, 3.4, '#b8321e')
    .triangle([3.5 + lean * 0.8, 0.5], 1, 6, 7, '#f2782c')
    .ellipse(3.5, 8, 1.8, 2.2, '#ffc94a')
    .ellipse(3.5, 8.5, 0.9, 1.2, '#fff3c4').canvas

function soft(width: number, height: number, stops: Stop[]) {
  const pen = penOn(width, height)
  const gradient = pen.createRadialGradient(0, 0, 0, 0, 0, width / 2)
  for (const [offset, colour] of stops) gradient.addColorStop(offset, colour)
  pen.translate(width / 2, height / 2)
  pen.scale(1, height / width)
  pen.fillStyle = gradient
  pen.fillRect(-width / 2, -width / 2, width, width)
  return pen.canvas
}

// Each soft picture by the key its texture gets
export const SOFT = {
  glow: () =>
    soft(64, 64, [
      [0, 'rgba(255,190,110,0.9)'],
      [0.35, 'rgba(255,140,60,0.35)'],
      [1, 'rgba(255,120,40,0)'],
    ]),
  glowBlue: () =>
    soft(64, 64, [
      [0, 'rgba(150,200,255,0.9)'],
      [0.4, 'rgba(90,150,255,0.3)'],
      [1, 'rgba(60,100,255,0)'],
    ]),
  glowRed: () =>
    soft(64, 64, [
      [0, 'rgba(255,90,60,0.95)'],
      [0.4, 'rgba(220,40,30,0.35)'],
      [1, 'rgba(200,20,20,0)'],
    ]),
  shadow: () =>
    soft(26, 12, [
      [0, 'rgba(0,0,0,0.55)'],
      [0.7, 'rgba(0,0,0,0.3)'],
      [1, 'rgba(0,0,0,0)'],
    ]),
}
