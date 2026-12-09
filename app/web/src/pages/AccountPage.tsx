// Tài khoản (tương ứng màn Cài đặt của mobile; web dùng chung địa chỉ với máy chủ nên không có ô địa chỉ máy chủ).
import { BookOpen, LogOut, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ApiError } from '../api'
import { FieldRow } from '../components/booklet'
import { formatDate } from '../format'
import { go } from '../router'
import { useStore } from '../store'

export function AccountPage() {
  const { session, history, signOut, clearHistory, setGuideSeen, model, conn } = useStore()
  const [error, setError] = useState<string | null>(null)
  const user = session?.user
  if (!user) return null

  async function wipe() {
    if (!window.confirm(`Xoá toàn bộ lịch sử?\n${history.length} kết quả của tài khoản ${user!.username} sẽ bị xoá vĩnh viễn trên máy chủ.`)) return
    try {
      await clearHistory()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không xoá được lịch sử.')
    }
  }

  return (
    <main className="sheet sheet--narrow">
      <h1 className="title">Tài khoản</h1>

      <section className="read__part" aria-labelledby="a-who">
        <h2 className="part-title" id="a-who">{user.display_name}</h2>
        <FieldRow label="Tên đăng nhập">@{user.username}</FieldRow>
        <FieldRow label="Ngày tạo"><span className="num">{formatDate(user.created_at)}</span></FieldRow>
        <FieldRow label="Số lần kiểm tra đã lưu"><span className="num">{history.length}</span></FieldRow>
        <FieldRow label="Máy chủ">
          {conn === 'ok' ? `${window.location.host} · ${model?.device ?? ''}` : 'chưa kết nối được'}
        </FieldRow>
        <div className="actions">
          <button type="button" className="btn btn--secondary" onClick={() => { signOut(); go('/login') }}>
            <LogOut size={18} strokeWidth={1.75} aria-hidden="true" /> Đăng xuất
          </button>
          <button type="button" className="btn btn--quiet" onClick={() => { setGuideSeen(false); go('/guide') }}>
            <BookOpen size={18} strokeWidth={1.75} aria-hidden="true" /> Xem lại hướng dẫn chụp ảnh
          </button>
        </div>
      </section>

      <section className="read__part" aria-labelledby="a-data">
        <h2 className="part-title" id="a-data">Dữ liệu của bạn</h2>
        <p className="lead">
          Ảnh và kết quả được lưu trên máy chủ theo tài khoản này. Bạn có thể xoá từng kết quả trong lịch sử, hoặc
          xoá tất cả cùng lúc.
        </p>
        <button type="button" className="btn btn--danger" onClick={wipe} disabled={!history.length}>
          <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" /> Xoá toàn bộ lịch sử ({history.length})
        </button>
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
    </main>
  )
}
