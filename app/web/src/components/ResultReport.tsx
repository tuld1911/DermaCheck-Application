// Phiếu kết quả — một trang trong sổ khám: dòng trường in sẵn, kết luận, con dấu nguy cơ, xác suất, ảnh Grad-CAM, lưu ý.
import { Info } from 'lucide-react'
import { useState } from 'react'
import type { ModelInfo, PredictResult } from '../api'
import { FieldRow, PhotoPlate, Stamp } from './booklet'

const pct = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`
const two = (n: number) => String(n).padStart(2, '0')
const dateOf = (d: Date) => `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`
const timeOf = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`

interface Props {
  state: 'empty' | 'busy' | 'done' | 'error'
  result: PredictResult | null
  error: string | null
  model: ModelInfo | null
  analyzedAt: Date | null
  /** Kết quả vừa phân tích xong (không phải mở lại từ lịch sử) → con dấu "đóng" xuống một lần. */
  fresh?: boolean
  /** Số trang trong sổ: lần kiểm tra thứ N của tài khoản. */
  page?: number | null
}

/** Câu giới hạn về da sẫm màu, lấy số thật từ đánh giá ngoài (DDI, tông V–VI) nếu máy chủ có. */
function darkSkinNote(model: ModelInfo | null): string {
  const ddi = model?.evaluation?.external?.find((x) => x.name === 'ddi')
  const sens = ddi?.by_tone?.find((t) => t.group === '56')?.sensitivity
  return sens != null
    ? `Với da sẫm màu (tông V–VI), mô hình dễ bỏ sót ung thư da hơn: trên bộ ảnh DDI chưa từng dùng để huấn luyện, nó chỉ nhận ra ${pct(sens)} ca ác tính ở nhóm da này. Nếu da bạn sẫm màu, đừng dựa vào kết quả "nguy cơ thấp".`
    : 'Mô hình kém tin cậy hơn với da sẫm màu (tông V–VI). Nếu da bạn sẫm màu, đừng dựa vào kết quả "nguy cơ thấp".'
}

export function ResultReport({ state, result, error, model, analyzedAt, fresh, page }: Props) {
  const [view, setView] = useState<'gradcam' | 'input'>('gradcam')

  if (state === 'busy') {
    return (
      <section className="slip slip--status" aria-live="polite">
        <span className="ink-progress" aria-hidden="true" />
        <p className="slip__status">Đang phân tích ảnh…</p>
      </section>
    )
  }

  if (state === 'error') {
    return (
      <section className="slip slip--error" role="alert">
        <h2 className="slip__title">Chưa phân tích được</h2>
        <p>{error}</p>
      </section>
    )
  }

  if (state === 'empty' || !result) {
    return (
      <section className="slip slip--empty">
        <h2 className="slip__title">Chưa có ảnh nào được phân tích</h2>
        <p className="lead">
          Chọn hoặc chụp một ảnh, kết quả sẽ hiện ở đây và được lưu vào lịch sử.
          {model && ` Mô hình xếp ảnh vào một trong ${model.classes.length} nhóm:`}
        </p>
        <dl className="classes">
          {(model?.classes ?? []).map((c) => (
            <div key={c.label}>
              <dt>{c.display}</dt>
              <dd>{c.description}</dd>
            </div>
          ))}
        </dl>
      </section>
    )
  }

  const { prediction, probabilities, risk, warnings, images } = result
  const shown = view === 'gradcam' && images?.gradcam ? images.gradcam : images?.input
  const version = result.model_version ?? (model?.architecture ?? 'model').split('.')[0]

  return (
    <article className="slip" aria-live="polite">
      <header className="slip__head">
        <h2 className="slip__name">
          Phiếu kết quả{page ? <span className="slip__page num"> · Trang {page}</span> : null}
        </h2>
        <div className="slip__row">
          {images?.input && (
            <span className="slip__photo"><PhotoPlate><img src={images.input} alt="Ảnh đã phân tích" /></PhotoPlate></span>
          )}
          <div className="slip__fields">
            {analyzedAt && <FieldRow label="Ngày"><span className="num">{dateOf(analyzedAt)}</span></FieldRow>}
            {analyzedAt && <FieldRow label="Giờ"><span className="num">{timeOf(analyzedAt)}</span></FieldRow>}
            <FieldRow label="Mô hình"><span className="annot">{version}</span></FieldRow>
          </div>
        </div>
      </header>

      <div className="verdict">
        <div className="verdict__text">
          <h3 className="verdict__name">{prediction.display}</h3>
          {prediction.description && <p className="verdict__desc">{prediction.description}</p>}
          <p className="verdict__conf">
            Độ tin cậy <strong className="num">{pct(prediction.confidence)}</strong>
            {result.uncertain && <span className="annot"> · mô hình không chắc chắn</span>}
          </p>
        </div>
        {risk && <Stamp level={risk.level} fresh={fresh} />}
      </div>

      {risk && (
        <p className={`advice advice--${risk.level}`}>
          {risk.advice} <span className="num">(xác suất ác tính {pct(risk.malignant_probability)})</span>
        </p>
      )}

      {/* xác suất · ảnh vùng chú ý · lưu ý: một cột khi hẹp, hai cột (ảnh bên phải) trong trang sổ rộng */}
      <div className="slip__cols">
      <section className="slip__block" aria-labelledby="probs-title">
        <h3 className="block-title" id="probs-title">Xác suất theo nhóm</h3>
        {probabilities.map((p, i) => (
          <div className="prob" key={p.label}>
            <FieldRow label={p.display} strong={i === 0}><span className="num">{pct(p.probability)}</span></FieldRow>
            <span className="prob__track" aria-hidden="true">
              <span className={`prob__bar${i === 0 ? ' prob__bar--top' : ''}`}
                style={{ width: `${Math.max(p.probability * 100, 0.6)}%` }} />
            </span>
          </div>
        ))}
      </section>

      {shown && (
        <figure className="slip__block evidence">
          <div className="seg" role="tablist" aria-label="Chế độ xem ảnh">
            {images?.gradcam && (
              <button type="button" role="tab" aria-selected={view === 'gradcam'} className="seg__btn"
                onClick={() => setView('gradcam')}>Vùng mô hình chú ý</button>
            )}
            <button type="button" role="tab" aria-selected={view === 'input'} className="seg__btn"
              onClick={() => setView('input')}>Ảnh đã cắt</button>
          </div>
          <PhotoPlate>
            <img src={shown} alt={view === 'gradcam' ? 'Bản đồ Grad-CAM chồng lên ảnh' : 'Ảnh đầu vào của mô hình'} />
          </PhotoPlate>
          {view === 'gradcam' && (
            <figcaption>
              Giải thích gần đúng: vùng đỏ ảnh hưởng mạnh nhất đến kết quả, không phải vị trí tổn thương đã được xác nhận.
            </figcaption>
          )}
        </figure>
      )}

      <section className="notes" role="note" aria-labelledby="notes-title">
        <h3 className="notes__title" id="notes-title">
          <Info size={18} strokeWidth={1.75} aria-hidden="true" /> Điều cần biết về kết quả này
        </h3>
        <ul>
          {warnings.map((w) => <li key={w}>{w}</li>)}
          <li>{darkSkinNote(model)}</li>
        </ul>
      </section>
      </div>

      <footer className="slip__foot">
        <p className="disclaimer">{result.disclaimer}</p>
        <p className="slip__meta num">
          Phân tích {Math.round(result.inference_ms)} ms{result.total_ms ? ` · kèm Grad-CAM ${Math.round(result.total_ms)} ms` : ''}
        </p>
      </footer>
    </article>
  )
}
