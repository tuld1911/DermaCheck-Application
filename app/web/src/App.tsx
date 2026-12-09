// Khung ứng dụng web — cùng luồng với bản mobile: đăng nhập → Lịch sử → Kiểm tra / Kết quả / Về mô hình / Tài khoản.
// Thế giới thị giác: sổ khám bệnh (thanh trên màu bìa sổ, trang giấy, con dấu nguy cơ) — xem DESIGN.md.
import { UserRound } from 'lucide-react'
import { useEffect } from 'react'
import { BrandMark } from './components/booklet'
import { ModelPanel } from './components/ModelPanel'
import { AccountPage } from './pages/AccountPage'
import { CheckPage } from './pages/CheckPage'
import { GuidePage } from './pages/GuidePage'
import { HistoryPage } from './pages/HistoryPage'
import { LoginPage } from './pages/LoginPage'
import { ResultPage } from './pages/ResultPage'
import { useRoute } from './router'
import { StoreProvider, useStore } from './store'

function Shell() {
  const { session, model } = useStore()
  const route = useRoute()
  const routeKey = route.name === 'result' ? `result/${route.id}` : route.name

  // mỗi trang mới mở từ đầu trang (điều hướng bằng #hash không tự cuộn lên)
  useEffect(() => { window.scrollTo(0, 0) }, [routeKey])

  // chưa đăng nhập → chỉ có màn đăng nhập (giống Stack.Protected của mobile)
  if (!session) return <LoginPage />

  const tab = route.name === 'about' ? 'about' : route.name === 'account' ? 'account' : 'history'
  let page
  switch (route.name) {
    case 'check': page = <CheckPage />; break
    case 'result': page = <ResultPage id={route.id} />; break
    case 'about': page = (
      <main className="sheet sheet--narrow">
        <h1 className="title">Về mô hình</h1>
        <ModelPanel model={model} />
      </main>
    ); break
    case 'account': page = <AccountPage />; break
    case 'guide': page = <GuidePage />; break
    default: page = <HistoryPage />
  }

  const link = (href: string, name: typeof tab, text: string) => (
    <a href={href} className={`cover__link${tab === name ? ' cover__link--on' : ''}`}
      aria-current={tab === name ? 'page' : undefined}>{text}</a>
  )

  return (
    <div className="app">
      <header className="cover">
        <a className="cover__brand" href="#/" aria-label="DermaCheck — về lịch sử">
          <BrandMark size={22} />
          <span className="cover__name">DermaCheck</span>
        </a>
        <nav className="cover__nav" aria-label="Điều hướng chính">
          {link('#/', 'history', 'Lịch sử')}
          {link('#/about', 'about', 'Về mô hình')}
          <a href="#/account" className={`cover__link cover__account${tab === 'account' ? ' cover__link--on' : ''}`}
            aria-current={tab === 'account' ? 'page' : undefined}
            aria-label={`Tài khoản ${session.user.display_name}`}>
            <UserRound size={18} strokeWidth={1.75} aria-hidden="true" />
            <span className="cover__who">{session.user.display_name}</span>
          </a>
        </nav>
      </header>
      {page}
      <footer className="foot">
        Nguyên mẫu nghiên cứu, luận văn Thạc sĩ Kỹ thuật Phần mềm. Không dùng để tự chẩn đoán.
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  )
}
