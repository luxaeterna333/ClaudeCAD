interface Props {
  size?: number
  color?: string
  /** Включить медленное вращение */
  spin?: boolean
}

/**
 * Иконка Claude — реконструкция референса 1:1.
 *
 * Спека: 12 лучей с конкретными углами/длинами/ширинами на canvas 900×900px.
 * Центр — иррегулярный полигон (~120px диаметр).
 * Лучи: tapered polygons с почти-параллельными сторонами, плоским концом и
 * 45° обрезанными углами (octagonal-like tip).
 *
 * НЕ симметрично. НЕ сглажено. НЕ улучшено. Точное соответствие референсу.
 */

// 12 лучей строго по спеке. angle в градусах, length/width в px (900px canvas).
const RAY_SPECS = [
  { angle: 2,   length: 255, width: 42 },
  { angle: 18,  length: 230, width: 48 },
  { angle: 42,  length: 270, width: 72 },
  { angle: 79,  length: 225, width: 46 },
  { angle: 117, length: 285, width: 68 },
  { angle: 145, length: 250, width: 58 },
  { angle: 181, length: 240, width: 36 },
  { angle: 214, length: 235, width: 52 },
  { angle: 235, length: 265, width: 44 },
  { angle: 272, length: 255, width: 50 },
  { angle: 310, length: 230, width: 40 },
  { angle: 338, length: 260, width: 56 },
]

// Параметры центрального иррегулярного полигона (9 вершин)
const CORE_JITTER = [1.05, 0.92, 1.08, 0.96, 1.02, 0.88, 1.06, 0.94, 1.10]
const CORE_ANGLE_OFFS = [3, -5, 7, -2, 4, -6, 1, -4, 5]

// Спека → 900px canvas. Наш viewBox 24×24 — пересчитываем.
const VIEWBOX = 24
const CX = 12, CY = 12
const SCALE = VIEWBOX / 900

function buildBurstPath(): string {
  let path = ''

  // ─── Центральный иррегулярный полигон (~120px диаметр, не круг) ────
  const coreR = (120 / 2) * SCALE  // = 1.6
  const N = CORE_JITTER.length
  for (let i = 0; i < N; i++) {
    const a = ((i * 360 / N) + CORE_ANGLE_OFFS[i]) * Math.PI / 180
    const r = coreR * CORE_JITTER[i]
    const x = CX + r * Math.cos(a)
    const y = CY + r * Math.sin(a)
    path += (i === 0 ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(2)
  }
  path += 'Z'

  // ─── 12 лучей со спецификой каждого ────────────────────────────────
  for (const r of RAY_SPECS) {
    const a = r.angle * Math.PI / 180
    const cx = Math.cos(a), sx = Math.sin(a)         // вдоль луча
    const pc = -sx, ps = cx                          // перпендикулярно лучу

    const halfW = (r.width / 2) * SCALE
    const len = r.length * SCALE
    // База — слегка внутри core чтобы луч сливался с центральным полигоном
    const baseR = coreR * 0.45
    // 45° угловой срез — глубина чуть меньше половины ширины
    const chamfer = halfW * 0.45

    // 6 вершин полигона: base-L, base-R, tip-R-outer, tip-R-inner, tip-L-inner, tip-L-outer.
    // Между tip-outer и tip-inner проходит 45°-cut под чамфер.
    const v1x = CX + cx * baseR + pc * halfW
    const v1y = CY + sx * baseR + ps * halfW
    const v2x = CX + cx * baseR - pc * halfW
    const v2y = CY + sx * baseR - ps * halfW
    const v3x = CX + cx * (len - chamfer) - pc * halfW
    const v3y = CY + sx * (len - chamfer) - ps * halfW
    const v4x = CX + cx * len - pc * (halfW - chamfer)
    const v4y = CY + sx * len - ps * (halfW - chamfer)
    const v5x = CX + cx * len + pc * (halfW - chamfer)
    const v5y = CY + sx * len + ps * (halfW - chamfer)
    const v6x = CX + cx * (len - chamfer) + pc * halfW
    const v6y = CY + sx * (len - chamfer) + ps * halfW

    path += `M${v1x.toFixed(2)} ${v1y.toFixed(2)}`
    path += `L${v2x.toFixed(2)} ${v2y.toFixed(2)}`
    path += `L${v3x.toFixed(2)} ${v3y.toFixed(2)}`
    path += `L${v4x.toFixed(2)} ${v4y.toFixed(2)}`
    path += `L${v5x.toFixed(2)} ${v5y.toFixed(2)}`
    path += `L${v6x.toFixed(2)} ${v6y.toFixed(2)}`
    path += 'Z'
  }

  return path
}

const BURST_PATH = buildBurstPath()

export function ClaudeSpark({ size = 24, color = 'currentColor', spin }: Props) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24"
      fill={color}
      // Чёткие края — никакого smoothing/antialias-tricks
      shapeRendering="geometricPrecision"
      style={spin ? { animation: 'spin 12s linear infinite' } : undefined}
    >
      <path d={BURST_PATH} fillRule="nonzero" />
    </svg>
  )
}
