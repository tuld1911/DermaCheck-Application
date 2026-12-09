// Kiểm tra một vùng da: chọn ảnh → tự gửi phân tích → phiếu kết quả, đã lưu vào lịch sử.
import { Check, ImagePlus, RotateCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api'
import type { PredictResult } from '../api'
import { ResultReport } from '../components/ResultReport'
import { UploadPanel } from '../components/UploadPanel'
import { useStore } from '../store'

type Phase = 'empty' | 'busy' | 'done' | 'error'

export function CheckPage() {
  const { analyze, model, session, conn } = useStore()
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('empty')
  const [result, setResult] = useState<PredictResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [analyzedAt, setAnalyzedAt] = useState<Date | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const pickRef = useRef<HTMLInputElement | null>(null)

  // giải phóng object URL của ảnh xem trước; huỷ yêu cầu đang chạy khi rời màn hình
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  useEffect(() => () => abortRef.current?.abort(), [])

  async function run(f: File) {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setPhase('busy')
    setError(null)
    setResult(null)
    try {
      const r = await analyze(f, ctrl.signal)
      setResult(r)
      setAnalyzedAt(r.history ? new Date(r.history.created_at * 1000) : new Date())
      setPhase('done')
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      setError(e instanceof ApiError ? e.message : 'Đã có lỗi không xác định.')
      setPhase('error')
    }
  }

  function select(f: File) {
    setFile(f)
    setPreview(URL.createObjectURL(f))
    run(f) // giống mobile: chọn xong là gửi phân tích ngay
  }

  const other = (
    <button type="button" className="btn btn--quiet" onClick={() => pickRef.current?.click()}>
      <ImagePlus size={18} strokeWidth={1.75} aria-hidden="true" /> {phase === 'done' ? 'Kiểm tra vùng da khác' : 'Ảnh khác'}
    </button>
  )
  const actions = phase === 'error' ? (
    <>
      <button type="button" className="btn btn--primary" onClick={() => file && run(file)}>
        <RotateCw size={18} strokeWidth={1.75} aria-hidden="true" /> Thử lại
      </button>
      {other}
    </>
  ) : phase === 'done' ? (
    <>
      <a className="btn btn--primary" href="#/">Về lịch sử</a>
      {other}
    </>
  ) : (
    <button type="button" className="btn btn--primary" disabled>Đang phân tích…</button>
  )

  // trang thứ N trong sổ = vị trí tính từ lần kiểm tra đầu tiên (lịch sử sắp mới → cũ)
  const page = result?.history?.page ?? null

  const server = conn === 'down' ? 'Chưa kết nối được máy chủ'
    : model ? 'Máy chủ sẵn sàng' : 'Đang kết nối máy chủ…'

  return (
    <main className={`sheet sheet--wide check check--${phase}`}>
      <UploadPanel
        previewUrl={preview}
        busy={phase === 'busy'}
        onSelect={select}
        onClientError={(m) => { setError(m); setPhase('error') }}
        actions={actions}
        pickRef={pickRef}
        status={
          <p className={`server server--${conn === 'down' ? 'down' : model ? 'ok' : 'wait'}`} role="status">
            <span className="server__dot" aria-hidden="true" /> {server}
          </p>
        }
      />
      <div className="check__result">
        {phase === 'done' && result?.history && (
          <p className="saved" role="status">
            <Check size={16} strokeWidth={2} aria-hidden="true" /> Đã ghi vào lịch sử của {session?.user.display_name}
          </p>
        )}
        <ResultReport state={phase} result={result} error={error} model={model} analyzedAt={analyzedAt} fresh page={page} />
      </div>
    </main>
  )
}
