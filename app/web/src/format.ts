// Định dạng ngày giờ / tên — giống bản mobile (store.tsx).
const two = (n: number) => String(n).padStart(2, '0')

/** created_at của server tính bằng giây. */
export function formatTime(sec: number): string {
  const d = new Date(sec * 1000)
  return `${two(d.getHours())}:${two(d.getMinutes())}`
}

export function formatDate(sec: number): string {
  const d = new Date(sec * 1000)
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Nhãn nhóm ngày cho lịch sử: Hôm nay / Hôm qua / dd/mm/yyyy. */
export function dayLabel(sec: number, now = Date.now()): string {
  const d = new Date(sec * 1000)
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(new Date(now)) - start(d)) / 86400000)
  return diff === 0 ? 'Hôm nay' : diff === 1 ? 'Hôm qua' : formatDate(sec)
}

/** Tên tiếng Việt: chữ cái đầu của tên (từ cuối). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return (parts[parts.length - 1] ?? '?').charAt(0).toUpperCase()
}
