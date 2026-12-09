// Biểu đồ độ chính xác theo 6 tông da Fitzpatrick (I → VI) — màu cột là màu tông da (dữ liệu, không trang trí).
import type { ToneMetric } from '../api'
import { TONES } from '../tones'

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']

export function ToneChart({ data }: { data: ToneMetric[] }) {
  const byTone = new Map(data.map((d) => [d.tone, d]))
  return (
    <figure className="tones" aria-label="Độ chính xác theo tông da Fitzpatrick">
      <div className="tones__bars">
        {TONES.map((c, i) => {
          const m = byTone.get(String(i + 1))
          const pct = m ? m.accuracy * 100 : 0
          return (
            <div className="tones__col" key={c}>
              <span className="tones__value">{m ? `${pct.toFixed(0)}%` : '—'}</span>
              <div className="tones__track">
                <div className="tones__bar" style={{ height: `${pct}%`, background: c }} />
              </div>
              <span className="tones__label">{ROMAN[i]}</span>
              <span className="tones__n">{m ? `${m.n} ảnh` : ''}</span>
            </div>
          )
        })}
      </div>
    </figure>
  )
}

/** Sáu ô màu tông da nhỏ (dùng trong hướng dẫn chụp). */
export function ToneSwatches() {
  return (
    <span className="swatches" aria-hidden="true">
      {TONES.map((t) => <span key={t} style={{ background: t }} />)}
    </span>
  )
}
