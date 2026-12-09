// Hướng dẫn chụp ảnh — tự mở lần đầu đăng nhập trên trình duyệt này.
import { Crop, Focus, Palette, Stethoscope, Sun, ZoomIn } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ToneSwatches } from '../components/ToneStrip'
import { go } from '../router'
import { useStore } from '../store'

const TIPS: { title: string; text: string; Icon: LucideIcon }[] = [
  { title: 'Vết cần kiểm tra ở giữa ảnh', text: 'Mỗi lần chỉ chụp một vùng tổn thương, đặt vào giữa khung.', Icon: Focus },
  { title: 'Chụp gần, rõ nét', text: 'Giữ máy cách da khoảng 10–20 cm, chạm vào màn hình để lấy nét vào vết.', Icon: ZoomIn },
  { title: 'Đủ sáng, tránh chói', text: 'Dùng ánh sáng tự nhiên. Tránh đèn flash chiếu thẳng và bóng đổ che vết.', Icon: Sun },
  { title: 'Không dùng bộ lọc', text: 'Tắt chế độ làm đẹp và bộ lọc màu. Màu da thật quan trọng cho kết quả.', Icon: Palette },
  { title: 'Cắt vuông quanh vết', text: 'Vết chiếm phần lớn ảnh nhưng vẫn thấy một chút da xung quanh.', Icon: Crop },
]

export function GuidePage() {
  const { setGuideSeen } = useStore()
  function done() {
    setGuideSeen(true)
    go('/')
  }
  return (
    <main className="sheet sheet--narrow">
      <h1 className="title">Cách chụp ảnh</h1>
      <p className="lead">Ảnh càng rõ, kết quả càng đáng tin. Kiểm tra năm điều sau trước khi chụp.</p>
      <ul className="tips">
        {TIPS.map(({ title, text, Icon }) => (
          <li key={title}>
            <Icon className="tips__icon" size={22} strokeWidth={1.6} aria-hidden="true" />
            <span>
              <strong className="tips__title">{title}</strong>
              <span className="tips__text">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <section className="urgent" aria-labelledby="urgent-title">
        <h2 className="urgent__title" id="urgent-title">
          <Stethoscope size={20} strokeWidth={1.75} aria-hidden="true" /> Đi khám bác sĩ ngay, không cần chờ app, nếu vết:
        </h2>
        <ul>
          <li>chảy máu, loét hoặc không lành sau vài tuần</li>
          <li>thay đổi nhanh về kích thước, hình dạng hoặc màu sắc</li>
          <li>đau, ngứa nhiều hoặc lan rộng</li>
        </ul>
      </section>
      <p className="tone-note">
        <ToneSwatches />
        Ứng dụng dành cho mọi màu da. Đừng chỉnh màu hay làm mịn da trước khi gửi.
      </p>
      <button type="button" className="btn btn--primary btn--block" onClick={done}>Đã hiểu, bắt đầu</button>
    </main>
  )
}
