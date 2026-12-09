import type { TextStyle } from 'react-native'

// Hệ token thiết kế DermaCheck (mobile) — "Sổ khám bệnh", chung thương hiệu với bản web (xem DESIGN.md).
// Bìa sổ xanh, trang giấy xanh-xám (không phải kem), mực xanh đen; con dấu nguy cơ là điểm nhấn duy nhất.
// Mực dấu đỏ/cam/xanh chỉ dùng cho mức nguy cơ; tím chỉ dùng cho chú thích về mô hình.
export const C = {
  cover: '#2b4a6c',
  coverDeep: '#213a56',
  onCover: '#f3f6fa',
  onCover2: '#c6d3e2',
  paper: '#eef2f6',
  sheet: '#f8fafc',
  paper2: '#e2e8ef',
  ink: '#16233a',
  ink2: '#3d4c62', // chữ phụ: 8.0:1 trên paper
  ink3: '#56657a', // chú thích nhỏ: 5.6:1 trên paper
  rule: '#b9c5d3',
  ruleStrong: '#6b7d93', // viền ô nhập: 3.9:1
  high: '#b3322a',
  medium: '#a35f0c',
  low: '#2d684a',
  annot: '#5b3fa0',
}

// Thang Fitzpatrick I → VI (biểu đồ theo tông da, ô màu trong hướng dẫn)
export const TONES = ['#F3D8C2', '#E3B993', '#C99466', '#A06C45', '#734A2F', '#46291B']

export const F = {
  body: 'BeVietnamPro_400Regular',
  medium: 'BeVietnamPro_500Medium',
  semibold: 'BeVietnamPro_600SemiBold',
  bold: 'BeVietnamPro_700Bold',
  serif: 'NotoSerif_400Regular', // tiêu đề và kết luận — như chữ in trên trang sổ
  serifSemi: 'NotoSerif_600SemiBold',
  serifBold: 'NotoSerif_700Bold',
}

/** Số liệu thẳng cột. */
export const NUM: TextStyle = { fontVariant: ['tabular-nums'] }

export const RISK = {
  high: { word: 'cao', color: C.high },
  medium: { word: 'trung bình', color: C.medium },
  low: { word: 'thấp', color: C.low },
} as const

/** Số thập phân kiểu Việt: 76,9% */
export const pct = (v?: number | null, digits = 1) =>
  v == null ? '—' : `${(v * 100).toFixed(digits).replace('.', ',')}%`
