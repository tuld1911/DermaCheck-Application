// Ngôn ngữ "sổ khám bệnh": dòng trường in sẵn (nhãn …… giá trị), con dấu nguy cơ, khung ảnh vuông, logo bìa sổ.
import type { ReactNode } from 'react'
import type { RiskLevel } from '../api'

export const RISK_WORD: Record<RiskLevel, string> = { high: 'cao', medium: 'trung bình', low: 'thấp' }

/** Một dòng trường như trên trang sổ: nhãn bên trái, giá trị bên phải, nối bằng dòng chấm. */
export function FieldRow({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div className={`field-row${strong ? ' field-row--strong' : ''}`}>
      <span className="field-row__label">{label}</span>
      <span className="field-row__leader" aria-hidden="true" />
      <span className="field-row__value">{children}</span>
    </div>
  )
}

/**
 * Con dấu mức nguy cơ — dấu ấn của thế giới sổ khám: mực đỏ / cam / xanh, nghiêng −6°.
 * `fresh`: vừa có kết quả → dấu "đóng" xuống trang một lần (tôn trọng prefers-reduced-motion).
 */
export function Stamp({ level, size = 'lg', fresh }: { level: RiskLevel; size?: 'lg' | 'sm'; fresh?: boolean }) {
  return (
    <span className={`stamp stamp--${level} stamp--${size}${fresh ? ' stamp--fresh' : ''}`}>
      <span className="stamp__top">Nguy cơ ác tính</span>
      <span className="stamp__word">{RISK_WORD[level]}</span>
    </span>
  )
}

/** Khung ảnh vuông, viền mảnh xanh bìa sổ — mọi ảnh cùng tỉ lệ để so theo thời gian. */
export function PhotoPlate({ children, size }: { children?: ReactNode; size?: number }) {
  return (
    <span className="plate" style={size ? { width: size, height: size } : undefined}>
      {children}
    </span>
  )
}

/** Logo: bìa sổ xanh với nhãn tên dán trên bìa và một chấm tổn thương. */
export function BrandMark({ size = 28, onCover = true }: { size?: number; onCover?: boolean }) {
  return (
    <svg className="brandmark" width={size} height={size * 1.2} viewBox="0 0 20 24" aria-hidden="true">
      <rect x="1" y="1" width="18" height="22" rx="1.5" fill={onCover ? '#f3f6fa' : '#2b4a6c'} />
      <rect x="4" y="5" width="12" height="7" fill={onCover ? '#2b4a6c' : '#f3f6fa'} />
      <circle cx="10" cy="17.5" r="2.2" fill="#b3322a" />
    </svg>
  )
}
