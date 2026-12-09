// Chọn / chụp ảnh vùng da: khung ảnh vuông, kéo thả trên máy tính, chụp trên điện thoại.
import { Camera, ImagePlus } from 'lucide-react'
import { useRef, useState } from 'react'
import type { DragEvent, ReactNode, RefObject } from 'react'
import { PhotoPlate } from './booklet'

const MAX_MB = 10

interface Props {
  previewUrl: string | null
  busy: boolean
  onSelect: (file: File) => void
  onClientError: (msg: string) => void
  /** Nút hành động khi đã có ảnh (thử lại, về lịch sử…). */
  actions?: ReactNode
  /** Mở hộp chọn ảnh từ bên ngoài (vd nút "Kiểm tra vùng da khác"). */
  pickRef?: RefObject<HTMLInputElement | null>
  status?: ReactNode
}

export function UploadPanel({ previewUrl, busy, onSelect, onClientError, actions, pickRef: outerPick, status }: Props) {
  const innerPick = useRef<HTMLInputElement>(null)
  const pickRef = outerPick ?? innerPick
  const camRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  function accept(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      onClientError('File này không phải ảnh. Hãy chọn ảnh JPEG hoặc PNG.')
      return
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      onClientError(`Ảnh lớn hơn ${MAX_MB} MB. Hãy chọn ảnh nhỏ hơn.`)
      return
    }
    onSelect(file)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    accept(e.dataTransfer.files?.[0])
  }

  return (
    <section className="capture" aria-labelledby="capture-title">
      <h1 id="capture-title" className="title">Kiểm tra một vùng da</h1>
      {status}

      <input ref={pickRef} type="file" accept="image/*" hidden
        onChange={(e) => { accept(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => { accept(e.target.files?.[0]); e.target.value = '' }} />

      {previewUrl ? (
        <PhotoPlate><img src={previewUrl} alt="Ảnh bạn đã chọn" /></PhotoPlate>
      ) : (
        <button
          type="button"
          className={`drop${dragging ? ' drop--over' : ''}`}
          onClick={() => pickRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <ImagePlus size={32} strokeWidth={1.5} aria-hidden="true" />
          <span className="drop__title">Đặt vết cần kiểm tra vào giữa ảnh</span>
          <span className="drop__sub only-pointer">Kéo thả ảnh vào đây, hoặc bấm để chọn ảnh.</span>
          <span className="drop__sub only-touch">Chạm để chọn ảnh từ thư viện.</span>
        </button>
      )}

      {previewUrl ? (
        actions && <div className="actions">{actions}</div>
      ) : (
        <div className="actions">
          <button type="button" className="btn btn--primary" onClick={() => pickRef.current?.click()} disabled={busy}>
            <ImagePlus size={18} strokeWidth={1.75} aria-hidden="true" /> Chọn ảnh
          </button>
          <button type="button" className="btn btn--secondary only-touch" onClick={() => camRef.current?.click()}>
            <Camera size={18} strokeWidth={1.75} aria-hidden="true" /> Chụp ảnh
          </button>
        </div>
      )}

      <a className="link" href="#/guide">Cách chụp để kết quả đáng tin hơn</a>
    </section>
  )
}
