// Một phiếu kết quả đã lưu: tải từ máy chủ, hiện phiếu, cho phép xoá.
// Dùng cho trang kết quả riêng (điện thoại) và trang phải của sổ mở (màn rộng).
import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ApiError } from '../api'
import type { HistoryItem } from '../api'
import { go } from '../router'
import { useStore } from '../store'
import { ResultReport } from './ResultReport'

export function SavedSlip({ id }: { id: string }) {
  const { getHistoryItem, removeHistory, model, history } = useStore()
  const [item, setItem] = useState<HistoryItem | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let alive = true
    getHistoryItem(id)
      .then((r) => { if (alive) { setItem(r); setError(null) } })
      .catch((e) => { if (alive) setError(e instanceof ApiError ? e.message : 'Không tải được kết quả.') })
    return () => { alive = false }
    // chỉ tải lại khi đổi id hoặc bấm "Thử lại" (getHistoryItem đổi danh tính mỗi khi lịch sử cập nhật)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt])

  const page = item?.page ?? history.find((h) => h.id === id)?.page ?? null

  async function remove() {
    if (!window.confirm('Xoá kết quả này?\nKết quả sẽ bị xoá vĩnh viễn khỏi lịch sử của bạn trên máy chủ.')) return
    setDeleting(true)
    try {
      await removeHistory(id)
      go('/')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không xoá được kết quả.')
      setDeleting(false)
    }
  }

  if (error && !item) {
    return (
      <section className="slip slip--error" role="alert">
        <h2 className="slip__title">Không mở được kết quả</h2>
        <p>{error}</p>
        <div className="actions">
          <button type="button" className="btn btn--secondary" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button>
        </div>
      </section>
    )
  }
  if (!item) {
    return (
      <section className="slip slip--status" aria-live="polite">
        <span className="ink-progress" aria-hidden="true" />
        <p className="slip__status">Đang tải kết quả…</p>
      </section>
    )
  }
  return (
    <>
      <ResultReport state="done" result={item.result} error={null} model={model}
        analyzedAt={new Date(item.created_at * 1000)} page={page} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="button" className="btn btn--danger" onClick={remove} disabled={deleting}>
        <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" /> {deleting ? 'Đang xoá…' : 'Xoá kết quả này'}
      </button>
    </>
  )
}
