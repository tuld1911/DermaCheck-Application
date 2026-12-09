// Xem lại một kết quả đã lưu (giống result/[id] của mobile).
// Màn rộng: mở trong sổ hai trang (mục lục vẫn ở bên trái); màn hẹp: một trang riêng có nút quay lại.
import { ChevronLeft } from 'lucide-react'
import { SavedSlip } from '../components/SavedSlip'
import { useWide } from '../useWide'
import { HistoryPage } from './HistoryPage'

export function ResultPage({ id }: { id: string }) {
  const wide = useWide()
  if (wide) return <HistoryPage selectedId={id} />
  return (
    <main className="sheet sheet--narrow">
      <a className="back" href="#/"><ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" /> Lịch sử</a>
      <SavedSlip key={id} id={id} />
    </main>
  )
}
