// Thành phần nhập liệu dùng chung (giống components/Screen.tsx của mobile).
import { Eye, EyeOff } from 'lucide-react'
import { useId, useState } from 'react'
import type { InputHTMLAttributes } from 'react'

export function Field({ label, hint, secure, ...input }: InputHTMLAttributes<HTMLInputElement> & {
  label: string
  hint?: string
  secure?: boolean
}) {
  const id = useId()
  const hintId = `${id}-hint`
  const [shown, setShown] = useState(false)
  return (
    <div className="input">
      <label className="input__label" htmlFor={id}>{label}</label>
      <div className="input__wrap">
        <input id={id} className="input__box" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          aria-describedby={hint ? hintId : undefined}
          {...input} type={secure && !shown ? 'password' : input.type ?? 'text'} />
        {secure && (
          <button type="button" className="input__eye" onClick={() => setShown((v) => !v)}
            aria-label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={shown}>
            {shown ? <EyeOff size={18} strokeWidth={1.75} /> : <Eye size={18} strokeWidth={1.75} />}
          </button>
        )}
      </div>
      {hint && <p className="input__hint" id={hintId}>{hint}</p>}
    </div>
  )
}
