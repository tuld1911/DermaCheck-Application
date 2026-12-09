// Hướng dẫn chụp ảnh — tự mở lần đầu đăng nhập trên máy này.
import Feather from '@expo/vector-icons/Feather'
import { useRouter } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'
import { Button, Screen } from '../components/Screen'
import type { IconName } from '../components/Screen'
import { useStore } from '../store'
import { C, F, TONES } from '../theme'

const TIPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'crosshair', title: 'Vết cần kiểm tra ở giữa ảnh', text: 'Mỗi lần chỉ chụp một vùng tổn thương, đặt vào giữa khung.' },
  { icon: 'zoom-in', title: 'Chụp gần, rõ nét', text: 'Giữ máy cách da khoảng 10–20 cm, chạm vào màn hình để lấy nét vào vết.' },
  { icon: 'sun', title: 'Đủ sáng, tránh chói', text: 'Dùng ánh sáng tự nhiên. Tránh đèn flash chiếu thẳng và bóng đổ che vết.' },
  { icon: 'droplet', title: 'Không dùng bộ lọc', text: 'Tắt chế độ làm đẹp và bộ lọc màu. Màu da thật quan trọng cho kết quả.' },
  { icon: 'crop', title: 'Cắt vuông quanh vết', text: 'Vết chiếm phần lớn ảnh nhưng vẫn thấy một chút da xung quanh.' },
]

const URGENT = [
  'chảy máu, loét hoặc không lành sau vài tuần',
  'thay đổi nhanh về kích thước, hình dạng hoặc màu sắc',
  'đau, ngứa nhiều hoặc lan rộng',
]

export default function GuideScreen() {
  const router = useRouter()
  const { setGuideSeen } = useStore()

  async function done() {
    await setGuideSeen(true)
    if (router.canGoBack()) router.back()
    else router.replace('/') // mở thẳng vào /guide (vd liên kết sâu) → không có màn trước để quay lại
  }

  return (
    <Screen>
      <Text style={s.lead}>Ảnh càng rõ, kết quả càng đáng tin. Kiểm tra năm điều sau trước khi chụp.</Text>
      <View style={s.tips}>
        {TIPS.map((t) => (
          <View key={t.title} style={s.tip}>
            <Feather name={t.icon} size={21} color={C.cover} style={{ marginTop: 2 }} />
            <View style={s.tipBody}>
              <Text style={s.tipTitle}>{t.title}</Text>
              <Text style={s.tipText}>{t.text}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={s.urgent}>
        <View style={s.urgentHead}>
          <Feather name="alert-octagon" size={19} color={C.high} style={{ marginTop: 1 }} />
          <Text style={s.urgentTitle}>Đi khám bác sĩ ngay, không cần chờ app, nếu vết:</Text>
        </View>
        {URGENT.map((t) => (
          <View key={t} style={s.bulletRow}>
            <View style={s.bulletDot} />
            <Text style={s.urgentItem}>{t}</Text>
          </View>
        ))}
      </View>
      <View style={s.toneRow}>
        <View style={s.swatches} importantForAccessibility="no">
          {TONES.map((t) => <View key={t} style={[s.swatch, { backgroundColor: t }]} />)}
        </View>
        <Text style={s.toneText}>Ứng dụng dành cho mọi màu da. Đừng chỉnh màu hay làm mịn da trước khi gửi.</Text>
      </View>
      <Button label="Đã hiểu, bắt đầu" onPress={done} />
    </Screen>
  )
}

const s = StyleSheet.create({
  lead: { fontFamily: F.body, fontSize: 15, color: C.ink2, lineHeight: 22 },
  tips: { borderTopWidth: 1, borderTopColor: C.cover },
  tip: { flexDirection: 'row', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.rule },
  tipBody: { flex: 1, gap: 2 },
  tipTitle: { fontFamily: F.serifSemi, fontSize: 17, lineHeight: 24, color: C.ink },
  tipText: { fontFamily: F.body, fontSize: 15, color: C.ink2, lineHeight: 22 },
  urgent: { borderWidth: 1, borderColor: C.high, backgroundColor: C.sheet, padding: 14, gap: 6 },
  urgentHead: { flexDirection: 'row', gap: 8, marginBottom: 2 },
  urgentTitle: { flex: 1, fontFamily: F.semibold, fontSize: 15, color: C.high, lineHeight: 22 },
  bulletRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingLeft: 4 },
  bulletDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.ink2, marginTop: 9 },
  urgentItem: { flex: 1, fontFamily: F.body, fontSize: 15, color: C.ink2, lineHeight: 22 },
  toneRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  swatches: { flexDirection: 'row' },
  swatch: { width: 16, height: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(22,35,58,0.3)' },
  toneText: { flex: 1, fontFamily: F.body, fontSize: 14, color: C.ink2, lineHeight: 20 },
})
