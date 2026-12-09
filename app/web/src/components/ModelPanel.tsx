// "Về mô hình" — đọc như trang thông tin trong sổ: dòng trường, độ chính xác theo tông da, kết quả trên dữ liệu ngoài.
import type { ModelInfo } from '../api'
import { TONES } from '../tones'
import { FieldRow } from './booklet'
import { ToneChart } from './ToneStrip'

const pct = (v?: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1).replace('.', ',')}%`)
const EXTERNAL_NAME: Record<string, string> = {
  ddi: 'DDI — ảnh lâm sàng, 100% có sinh thiết',
  pad: 'PAD-UFES-20 — ảnh chụp bằng điện thoại',
}
const GROUP_NAME: Record<string, string> = { '12': 'I–II', '34': 'III–IV', '56': 'V–VI' }
const GROUP_TONE: Record<string, number> = { '12': 1, '34': 3, '56': 5 }

export function ModelPanel({ model }: { model: ModelInfo | null }) {
  if (!model) return <p className="lead">Đang tải thông tin mô hình…</p>
  const ev = model.evaluation
  return (
    <div className="read">
      <section className="read__part" aria-labelledby="m-model">
        <h2 className="part-title" id="m-model">Mô hình đang dùng</h2>
        <FieldRow label="Kiến trúc">{model.architecture.split('.')[0]}</FieldRow>
        {model.version && (
          <FieldRow label="Phiên bản">
            <span className="annot">{model.version.version}</span>
          </FieldRow>
        )}
        {model.version && <FieldRow label="Mã kiểm tra (SHA-256)"><span className="num">{model.version.sha256}</span></FieldRow>}
        <FieldRow label="Tham số"><span className="num">{String(model.parameters_m).replace('.', ',')} triệu</span></FieldRow>
        <FieldRow label="Ảnh đầu vào"><span className="num">{model.input_size}×{model.input_size} px</span></FieldRow>
        <FieldRow label="Độ chính xác (tập kiểm tra)" strong><span className="num">{pct(model.test_metrics.accuracy)}</span></FieldRow>
        <FieldRow label="Macro-F1 (tập kiểm tra)"><span className="num">{pct(model.test_metrics.macro_f1)}</span></FieldRow>
        <FieldRow label="Thiết bị suy luận">{model.device}</FieldRow>
      </section>

      {ev && ev.accuracy_by_tone.length > 0 && (
        <section className="read__part" aria-labelledby="m-tone">
          <h2 className="part-title" id="m-tone">Độ chính xác theo tông da</h2>
          <p className="lead">
            Đo trên tập kiểm tra Fitzpatrick17k-C, từ tông I (sáng nhất) đến VI (sẫm nhất). Các cột trông đều nhau
            một phần vì ảnh da sẫm trong tập này phần lớn là bệnh dễ nhận biết. Hãy xem kết quả trên dữ liệu ngoài
            bên dưới.
          </p>
          <ToneChart data={ev.accuracy_by_tone} />
        </section>
      )}

      {ev?.external && ev.external.length > 0 && (
        <section className="read__part" aria-labelledby="m-ext">
          <h2 className="part-title" id="m-ext">Trên dữ liệu chưa từng thấy khi huấn luyện</h2>
          <p className="lead">
            Khả năng phát hiện ác tính (độ nhạy) giảm rõ trên da sẫm. Với da tông V–VI, kết quả kém tin cậy hơn,
            nên càng cần đi khám bác sĩ khi nghi ngờ.
          </p>
          {ev.external.map((x) => (
            <div className="ext" key={x.name}>
              <h3 className="ext__name">{EXTERNAL_NAME[x.name] ?? x.name.toUpperCase()}</h3>
              <FieldRow label="Số ảnh"><span className="num">{x.n.toLocaleString('vi-VN')}</span></FieldRow>
              <FieldRow label="AUROC"><span className="num">{x.auroc?.toFixed(2).replace('.', ',') ?? '—'}</span></FieldRow>
              <FieldRow label="Độ nhạy (phát hiện ác tính)"><span className="num">{pct(x.sensitivity)}</span></FieldRow>
              {x.by_tone?.map((t) => (
                <FieldRow key={t.group} strong={t.group === '56'}
                  label={<><span className="ext__swatch" style={{ background: TONES[GROUP_TONE[t.group] ?? 0] }} />
                    Độ nhạy, tông {GROUP_NAME[t.group] ?? t.group}</>}>
                  <span className="num">{pct(t.sensitivity)}</span>
                </FieldRow>
              ))}
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
