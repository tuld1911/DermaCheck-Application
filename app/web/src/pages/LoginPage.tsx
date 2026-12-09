// Đăng nhập: bìa sổ màu xanh với nhãn dán chứa ô nhập tài khoản; liên kết nhỏ để tạo tài khoản.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api'
import { BrandMark } from '../components/booklet'
import { Field } from '../components/ui'
import { useStore } from '../store'

export function LoginPage() {
  const { conn, signIn, signUp, signedOutReason } = useStore()
  const [register, setRegister] = useState(false)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = username.trim().length >= 3 && password.length >= (register ? 6 : 1)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!canSubmit || busy) return
    setBusy(true)
    setError(null)
    try {
      if (register) await signUp(username, password, displayName)
      else await signIn(username, password)
      window.location.hash = '/'
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Đã có lỗi không xác định.')
      setBusy(false)
    }
  }

  return (
    <main className="cover-page">
      <div className="cover-page__brand">
        <BrandMark size={44} />
        <h1 className="cover-page__name">DermaCheck</h1>
        <p className="cover-page__sub">Sổ kiểm tra da · nguyên mẫu nghiên cứu</p>
      </div>

      <form className="label-plate" onSubmit={submit} noValidate aria-label={register ? 'Tạo tài khoản' : 'Đăng nhập'}>
        {signedOutReason && !register && <p className="notice">{signedOutReason}</p>}
        <Field label="Tên đăng nhập" value={username} onChange={(e) => setUsername(e.target.value)}
          autoComplete="username" autoFocus
          hint={register ? 'Chữ thường không dấu, số, dấu chấm hoặc gạch dưới (3–32 ký tự).' : undefined} />
        {register && (
          <Field label="Tên hiển thị (không bắt buộc)" value={displayName} autoCapitalize="words" autoComplete="name"
            onChange={(e) => setDisplayName(e.target.value)} />
        )}
        <Field label="Mật khẩu" value={password} onChange={(e) => setPassword(e.target.value)} secure
          autoComplete={register ? 'new-password' : 'current-password'}
          hint={register ? 'Ít nhất 6 ký tự.' : undefined} />
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--primary btn--block" disabled={!canSubmit || busy}>
          {busy ? 'Đang xử lý…' : register ? 'Tạo tài khoản' : 'Đăng nhập'}
        </button>
        <p className="label-plate__switch">
          {register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
          <button type="button" className="link-btn" onClick={() => { setRegister(!register); setError(null) }}>
            {register ? 'Đăng nhập' : 'Tạo tài khoản'}
          </button>
        </p>
      </form>

      {conn === 'down' && <p className="cover-page__server" role="status">Không kết nối được máy chủ phân tích.</p>}
    </main>
  )
}
