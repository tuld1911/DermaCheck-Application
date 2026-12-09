// Màn chính = Lịch sử: các trang sổ theo ngày, mỗi lần kiểm tra một dòng có con dấu nguy cơ nhỏ.
import { Camera, ChevronRight, RefreshCw, TriangleAlert } from 'lucide-react'
import { useEffect } from 'react'
import type { HistorySummary } from '../api'
import { PhotoPlate, Stamp } from '../components/booklet'
import { SavedSlip } from '../components/SavedSlip'
import { dayLabel, formatTime } from '../format'
import { go } from '../router'
import { useStore } from '../store'
import { useWide } from '../useWide'

function byDay(items: HistorySummary[]) {
  const groups: { day: string; items: HistorySummary[] }[] = []
  for (const it of items) {
    const day = dayLabel(it.created_at)
    const last = groups[groups.length - 1]
    if (last && last.day === day) last.items.push(it)
    else groups.push({ day, items: [it] })
  }
  return groups
}

/** selectedId: trang đang mở ở bên phải khi màn rộng (mặc định là lần kiểm tra mới nhất). */
export function HistoryPage({ selectedId }: { selectedId?: string } = {}) {
  const { session, history, historyLoad, historyError, refreshHistory, guideSeen, conn } = useStore()
  const user = session?.user
  const loading = historyLoad === 'loading'
  const wide = useWide()
  // đang mở một kết quả cụ thể thì vẫn dàn hai trang, kể cả khi lịch sử chưa tải xong
  const spread = wide && (history.length > 0 || !!selectedId)
  const openId = spread ? (selectedId ?? history[0]?.id ?? null) : null

  // lần đầu đăng nhập trên trình duyệt này → mở hướng dẫn chụp ảnh
  useEffect(() => {
    if (!guideSeen) go('/guide')
  }, [guideSeen])

  const head = (
    <div className="sheet__head">
      <div>
        <h1 className="title">Lịch sử kiểm tra</h1>
        {history.length > 0 && (
          <p className="sub">{history.length} lần kiểm tra của {user?.display_name}, lưu trên máy chủ.</p>
        )}
      </div>
      <div className="sheet__actions">
        <button type="button" className="btn btn--quiet" onClick={refreshHistory} disabled={loading}>
          <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" /> {loading ? 'Đang tải…' : 'Tải lại'}
        </button>
        <a className="btn btn--primary" href="#/check">
          <Camera size={18} strokeWidth={1.75} aria-hidden="true" /> Kiểm tra vùng da
        </a>
      </div>
    </div>
  )

  const notices = (
    <>
      {conn === 'down' && (
        <p className="notice notice--warn" role="status">
          <TriangleAlert size={18} strokeWidth={1.75} aria-hidden="true" />
          Chưa kết nối được máy chủ phân tích. Hãy bật máy chủ rồi tải lại.
        </p>
      )}

      {historyLoad === 'error' && (
        <section className="slip slip--error" role="alert">
          <h2 className="slip__title">Không tải được lịch sử</h2>
          <p>{historyError}</p>
        </section>
      )}
    </>
  )

  const days = byDay(history).map((g) => (
    <section className="day" key={g.day} aria-labelledby={`d-${g.day}`}>
      <h2 className="day__title" id={`d-${g.day}`}>
        {g.day} <span className="day__count num">{g.items.length} lần</span>
      </h2>
      <ul className="entries">
        {g.items.map((h) => (
          <li key={h.id}>
            <a className="entry" href={`#/result/${encodeURIComponent(h.id)}`}
              aria-current={h.id === openId ? 'page' : undefined}>
              <PhotoPlate size={64}>{h.thumbnail && <img src={h.thumbnail} alt="" />}</PhotoPlate>
              <span className="entry__body">
                <span className="entry__verdict">{h.display}</span>
                {/* mỗi cụm không ngắt giữa chừng; chỉ xuống dòng ở dấu "·" */}
                <span className="entry__meta num">
                  {h.page != null && <><span>Trang {h.page}</span> · </>}
                  <span>{formatTime(h.created_at)}</span> · <span>tin cậy {(h.confidence * 100).toFixed(0)}%</span>
                  {h.uncertain && <> · <span className="annot">không chắc chắn</span></>}
                </span>
              </span>
              {h.risk_level && <Stamp level={h.risk_level} size="sm" />}
              <ChevronRight className="entry__chev" size={18} strokeWidth={1.75} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  ))

  // màn rộng: sổ mở hai trang — trái là mục lục (cuộn riêng), phải là phiếu của dòng đang chọn
  if (spread && openId) {
    return (
      <main className="spread">
        <nav className="spread__index" aria-label="Các lần kiểm tra">
          {head}
          {notices}
          <div className="spread__list">{days}</div>
        </nav>
        <div className="spread__page">
          <SavedSlip key={openId} id={openId} />
        </div>
      </main>
    )
  }

  return (
    <main className="sheet">
      {head}
      {notices}

      {history.length === 0 && historyLoad !== 'error' ? (
        <section className="empty">
          {loading ? <p className="lead">Đang tải lịch sử…</p> : (
            <>
              <h2 className="empty__title">Sổ còn trống</h2>
              <p className="lead">
                Chụp hoặc chọn ảnh một vùng da để phân tích. Mỗi lần kiểm tra được ghi thành một dòng ở đây, để bạn
                xem lại hoặc theo dõi một vết theo thời gian.
              </p>
              <a className="btn btn--primary" href="#/check">
                <Camera size={18} strokeWidth={1.75} aria-hidden="true" /> Kiểm tra lần đầu
              </a>
            </>
          )}
        </section>
      ) : days}
    </main>
  )
}
