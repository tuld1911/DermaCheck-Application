// Về mô hình: phiên bản đang chạy, độ chính xác theo tông da, kết quả trên dữ liệu ngoài, giới hạn.
import { useRouter } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'
import { FieldRow } from '../../components/booklet'
import { Button, CoverButton, Screen, Section } from '../../components/Screen'
import { useStore } from '../../store'
import { C, F, NUM, TONES, pct } from '../../theme'

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']
const GROUP = { '12': { name: 'I–II', tone: 1 }, '34': { name: 'III–IV', tone: 3 }, '56': { name: 'V–VI', tone: 5 } } as const
const EXT_NAME: Record<string, string> = { ddi: 'DDI — ảnh lâm sàng, 100% sinh thiết', pad: 'PAD-UFES-20 — ảnh điện thoại' }

const LIMITS = [
  'Đây là nguyên mẫu nghiên cứu, chưa được kiểm định lâm sàng và không phải thiết bị y tế.',
  'Mô hình chỉ xếp ảnh vào 3 nhóm lớn, không chẩn đoán bệnh cụ thể.',
  'Độ chính xác giảm với ảnh từ nguồn khác và với da sẫm màu.',
  'Bản đồ vùng chú ý (Grad-CAM) là giải thích gần đúng, không phải vị trí tổn thương đã xác nhận.',
]

export default function AboutScreen() {
  const router = useRouter()
  const { model, conn, recheck, session } = useStore()
  const account = <CoverButton icon="user" label={`Tài khoản ${session?.user.display_name ?? ''}`} onPress={() => router.push('/settings')} />

  if (!model) {
    return (
      <Screen cover title="Về mô hình" right={account}>
        <Text style={s.p}>
          {conn === 'checking' ? 'Đang tải thông tin mô hình…' : 'Chưa kết nối được máy chủ nên chưa có thông tin mô hình.'}
        </Text>
        <View style={s.row}>
          <Button label="Thử lại" icon="refresh-cw" onPress={recheck} style={s.flex} />
          <Button label="Cài đặt máy chủ" kind="secondary" onPress={() => router.push('/settings')} style={s.flex} />
        </View>
      </Screen>
    )
  }

  const ev = model.evaluation
  const byTone = new Map((ev?.accuracy_by_tone ?? []).map((t) => [t.tone, t]))
  return (
    <Screen cover title="Về mô hình" right={account}>
      <Section title="Mô hình đang dùng">
        <FieldRow label="Kiến trúc">{model.architecture.split('.')[0]}</FieldRow>
        {model.version && <FieldRow label="Phiên bản" valueStyle={s.annot}>{model.version.version}</FieldRow>}
        {model.version && <FieldRow label="Mã kiểm tra (SHA-256)">{model.version.sha256}</FieldRow>}
        <FieldRow label="Tham số">{`${String(model.parameters_m).replace('.', ',')} triệu`}</FieldRow>
        <FieldRow label="Ảnh đầu vào">{`${model.input_size}×${model.input_size} px`}</FieldRow>
        <FieldRow label="Độ chính xác (tập kiểm tra)" strong>{pct(model.test_metrics.accuracy)}</FieldRow>
        <FieldRow label="Macro-F1 (tập kiểm tra)">{pct(model.test_metrics.macro_f1)}</FieldRow>
        <Text style={s.p}>Xếp ảnh vào 3 nhóm: {model.classes.map((c) => c.display.toLowerCase()).join(', ')}.</Text>
      </Section>

      {ev && ev.accuracy_by_tone.length > 0 && (
        <Section title="Độ chính xác theo tông da">
          <Text style={s.p}>
            Đo trên tập kiểm tra Fitzpatrick17k-C, từ tông I (sáng nhất) đến VI (sẫm nhất). Các cột trông đều nhau một phần
            vì ảnh da sẫm trong tập này phần lớn là bệnh dễ nhận biết. Hãy xem kết quả trên dữ liệu ngoài bên dưới.
          </Text>
          <View style={s.chart} accessibilityLabel="Biểu đồ độ chính xác theo tông da">
            {TONES.map((c, i) => {
              const t = byTone.get(String(i + 1))
              return (
                <View key={c} style={s.col}>
                  <Text style={[s.colValue, NUM]}>{t ? `${(t.accuracy * 100).toFixed(0)}%` : '—'}</Text>
                  <View style={s.track}><View style={[s.bar, { height: `${(t?.accuracy ?? 0) * 100}%`, backgroundColor: c }]} /></View>
                  <Text style={s.colLabel}>{ROMAN[i]}</Text>
                  <Text style={[s.colN, NUM]}>{t ? `${t.n} ảnh` : ''}</Text>
                </View>
              )
            })}
          </View>
        </Section>
      )}

      {ev?.external && ev.external.length > 0 && (
        <Section title="Trên dữ liệu chưa từng thấy khi huấn luyện">
          <Text style={s.p}>
            Khả năng phát hiện ác tính (độ nhạy) giảm rõ trên da sẫm. Kết quả với tông da V–VI kém tin cậy hơn, đây là lý do
            càng cần đi khám bác sĩ khi nghi ngờ.
          </Text>
          {ev.external.map((x, k) => (
            <View key={x.name} style={[s.ext, k > 0 && s.extSep]}>
              <Text style={s.extHead}>{EXT_NAME[x.name] ?? x.name.toUpperCase()}</Text>
              <FieldRow label="Số ảnh">{x.n.toLocaleString('vi-VN')}</FieldRow>
              <FieldRow label="AUROC">{x.auroc?.toFixed(2).replace('.', ',') ?? '—'}</FieldRow>
              <FieldRow label="Độ nhạy chung">{pct(x.sensitivity)}</FieldRow>
              {(x.by_tone ?? []).map((t) => {
                const g = GROUP[t.group as keyof typeof GROUP]
                return (
                  <View key={t.group} style={s.toneRow}>
                    <View style={[s.swatch, { backgroundColor: TONES[g?.tone ?? 0] }]} />
                    <View style={s.flex}>
                      <FieldRow label={`Độ nhạy, tông ${g?.name ?? t.group}`} strong={t.group === '56'}>{pct(t.sensitivity)}</FieldRow>
                    </View>
                  </View>
                )
              })}
            </View>
          ))}
        </Section>
      )}

      <Section title="Giới hạn cần biết">
        {LIMITS.map((t) => (
          <View key={t} style={s.bulletRow}>
            <View style={s.bulletDot} />
            <Text style={s.bullet}>{t}</Text>
          </View>
        ))}
      </Section>
    </Screen>
  )
}

const s = StyleSheet.create({
  p: { fontFamily: F.body, fontSize: 15, color: C.ink2, lineHeight: 22 },
  annot: { color: C.annot, fontFamily: F.medium },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  chart: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginTop: 6 },
  col: { flex: 1, alignItems: 'center', gap: 4 },
  colValue: { fontFamily: F.semibold, fontSize: 13, color: C.ink },
  track: { width: '100%', height: 110, backgroundColor: C.paper2, justifyContent: 'flex-end' },
  bar: { width: '100%', borderWidth: StyleSheet.hairlineWidth, borderBottomWidth: 0, borderColor: 'rgba(22,35,58,0.3)' },
  colLabel: { fontFamily: F.serifSemi, fontSize: 15, color: C.ink },
  colN: { fontFamily: F.body, fontSize: 11, color: C.ink3 },
  ext: { paddingTop: 8, gap: 0 },
  extSep: { borderTopWidth: 1, borderTopColor: C.rule, marginTop: 8 },
  extHead: { fontFamily: F.semibold, fontSize: 15, color: C.ink, marginBottom: 2 },
  toneRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 12, height: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(22,35,58,0.3)' },
  bulletRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  bulletDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.ink2, marginTop: 9 },
  bullet: { flex: 1, fontFamily: F.body, fontSize: 15, color: C.ink, lineHeight: 22 },
})
