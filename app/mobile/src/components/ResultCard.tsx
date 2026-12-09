// Phiếu kết quả — một trang trong sổ khám: dòng ngày/giờ/mô hình, kết luận và con dấu nguy cơ trước,
// rồi xác suất (vì sao), ảnh vùng chú ý, lưu ý về ảnh (độ không chắc chắn), cuối cùng là lời nhắc.
import Feather from '@expo/vector-icons/Feather'
import { useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import type { ModelInfo, PredictResult } from '../api'
import { formatDate, formatTime, useStore } from '../store'
import { C, F, NUM, RISK, pct } from '../theme'
import { FieldRow, PhotoPlate, Stamp } from './booklet'

/** Câu giới hạn về da sẫm màu, lấy số thật từ đánh giá ngoài (DDI, tông V–VI) nếu máy chủ có. */
function darkSkinNote(model: ModelInfo | null): string {
  const ddi = model?.evaluation?.external?.find((x) => x.name === 'ddi')
  const sens = ddi?.by_tone?.find((t) => t.group === '56')?.sensitivity
  return sens != null
    ? `Với da sẫm màu (tông V–VI), mô hình dễ bỏ sót ung thư da hơn: trên bộ ảnh DDI chưa từng dùng để huấn luyện, nó chỉ nhận ra ${pct(sens)} ca ác tính ở nhóm da này. Nếu da bạn sẫm màu, đừng dựa vào kết quả "nguy cơ thấp".`
    : 'Mô hình kém tin cậy hơn với da sẫm màu (tông V–VI). Nếu da bạn sẫm màu, đừng dựa vào kết quả "nguy cơ thấp".'
}

export function ResultCard({ result, architecture, createdAt, fresh, page, showPhoto }: {
  result: PredictResult
  architecture?: string
  createdAt?: number // giây
  /** vừa phân tích xong → con dấu "đóng" xuống một lần */
  fresh?: boolean
  /** số trang trong sổ: lần kiểm tra thứ N của tài khoản */
  page?: number | null
  /** hiện ảnh nhỏ ở đầu phiếu (màn kết quả đã lưu; màn phân tích đã có ảnh phía trên) */
  showPhoto?: boolean
}) {
  const { model } = useStore()
  const [view, setView] = useState<'gradcam' | 'input'>('gradcam')
  const { prediction, probabilities, risk, warnings, images } = result
  const shown = view === 'gradcam' && images?.gradcam ? images.gradcam : images?.input
  const version = result.model_version ?? (architecture ?? 'model').split('.')[0]

  return (
    <View style={s.slip}>
      <View style={s.head}>
        <Text style={s.name} accessibilityRole="header">
          Phiếu kết quả{page ? <Text style={[s.page, NUM]}> · Trang {page}</Text> : null}
        </Text>
        <View style={s.headRow}>
          {showPhoto && images?.input && (
            <PhotoPlate size={72}><Image source={{ uri: images.input }} style={s.fill} accessibilityLabel="Ảnh đã phân tích" /></PhotoPlate>
          )}
          <View style={s.flex}>
            {!!createdAt && <FieldRow label="Ngày">{formatDate(createdAt)}</FieldRow>}
            {!!createdAt && <FieldRow label="Giờ">{formatTime(createdAt)}</FieldRow>}
            <FieldRow label="Mô hình" valueStyle={s.annot}>{version}</FieldRow>
          </View>
        </View>
      </View>

      <View style={s.verdict}>
        <Text style={s.verdictName} accessibilityRole="header">{prediction.display}</Text>
        {/* con dấu đóng đè lên đường kẻ đầu phiếu, như dấu thật */}
        {risk && <View style={s.stampAt}><Stamp level={risk.level} fresh={fresh} /></View>}
      </View>
      {!!prediction.description && <Text style={s.desc}>{prediction.description}</Text>}
      <View style={s.confRow}>
        <Text style={s.conf}>Độ tin cậy</Text>
        <Text style={[s.confValue, NUM]}>{pct(prediction.confidence)}</Text>
        {result.uncertain && <Text style={s.uncertain}>· mô hình không chắc chắn</Text>}
      </View>

      {risk && (
        <Text style={[s.advice, { color: RISK[risk.level].color }]}>
          {risk.advice} <Text style={[s.adviceNum, NUM]}>(xác suất ác tính {pct(risk.malignant_probability)})</Text>
        </Text>
      )}

      <View style={s.block}>
        <Text style={s.blockTitle} accessibilityRole="header">Xác suất theo nhóm</Text>
        {probabilities.map((p, i) => (
          <View key={p.label} style={s.prob}>
            <FieldRow label={p.display} strong={i === 0}>{pct(p.probability)}</FieldRow>
            <View style={s.track}>
              <View style={[s.bar, i === 0 && s.barTop, { width: `${Math.max(p.probability * 100, 0.6)}%` }]} />
            </View>
          </View>
        ))}
      </View>

      {shown && (
        <View style={s.block}>
          <View style={s.seg} accessibilityRole="tablist">
            {images?.gradcam && (
              <Pressable accessibilityRole="tab" accessibilityState={{ selected: view === 'gradcam' }}
                onPress={() => setView('gradcam')} style={[s.segBtn, view === 'gradcam' && s.segOn]}>
                <Text style={[s.segText, view === 'gradcam' && s.segTextOn]}>Vùng mô hình chú ý</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="tab" accessibilityState={{ selected: view === 'input' }}
              onPress={() => setView('input')} style={[s.segBtn, !!images?.gradcam && s.segSep, view === 'input' && s.segOn]}>
              <Text style={[s.segText, view === 'input' && s.segTextOn]}>Ảnh đã cắt</Text>
            </Pressable>
          </View>
          <PhotoPlate>
            <Image source={{ uri: shown }} style={s.fill}
              accessibilityLabel={view === 'gradcam' ? 'Bản đồ Grad-CAM chồng lên ảnh' : 'Ảnh đầu vào của mô hình'} />
          </PhotoPlate>
          {view === 'gradcam' && (
            <Text style={s.caption}>
              Giải thích gần đúng: vùng đỏ ảnh hưởng mạnh nhất đến kết quả, không phải vị trí tổn thương đã được xác nhận.
            </Text>
          )}
        </View>
      )}

      <View style={s.block}>
        <View style={s.notesHead}>
          <Feather name="info" size={17} color={C.annot} />
          <Text style={s.notesTitle} accessibilityRole="header">Điều cần biết về kết quả này</Text>
        </View>
        {[
          ...warnings,
          darkSkinNote(model),
        ].map((w) => (
          <View key={w} style={s.bulletRow}>
            <View style={s.bulletDot} />
            <Text style={s.note}>{w}</Text>
          </View>
        ))}
      </View>

      <View style={s.foot}>
        <Text style={s.disclaimer}>{result.disclaimer}</Text>
        <Text style={[s.meta, NUM]}>
          Phân tích {Math.round(result.inference_ms)} ms{result.total_ms ? ` · kèm Grad-CAM ${Math.round(result.total_ms)} ms` : ''}
        </Text>
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  slip: { backgroundColor: C.sheet, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.rule,
    marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 },
  head: { paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: C.cover },
  name: { fontFamily: F.serifSemi, fontSize: 18, lineHeight: 25, color: C.cover, marginBottom: 2 },
  annot: { color: C.annot, fontFamily: F.medium },
  page: { fontFamily: F.medium, fontSize: 15, color: C.ink3 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  stampAt: { marginTop: -28 },
  verdict: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, paddingTop: 18 },
  verdictName: { flex: 1, fontFamily: F.serifBold, fontSize: 34, lineHeight: 42, color: C.ink },
  desc: { fontFamily: F.body, fontSize: 15, color: C.ink2, lineHeight: 22, marginTop: 6 },
  confRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10 },
  conf: { fontFamily: F.body, fontSize: 15, color: C.ink2 },
  confValue: { fontFamily: F.bold, fontSize: 18, color: C.ink },
  uncertain: { fontFamily: F.medium, fontSize: 15, color: C.annot },
  advice: { fontFamily: F.medium, fontSize: 15, lineHeight: 22, paddingTop: 12, paddingBottom: 14,
    borderBottomWidth: 1, borderBottomColor: C.rule },
  adviceNum: { fontFamily: F.body, color: C.ink2 },
  block: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.rule, gap: 6 },
  blockTitle: { fontFamily: F.serifSemi, fontSize: 17, lineHeight: 24, color: C.ink },
  prob: { paddingBottom: 4 },
  track: { height: 4, backgroundColor: C.paper2 },
  bar: { height: '100%', backgroundColor: C.ruleStrong },
  barTop: { backgroundColor: C.cover },
  seg: { flexDirection: 'row', alignSelf: 'flex-start', borderWidth: 1, borderColor: C.cover, borderRadius: 4, overflow: 'hidden', marginBottom: 6 },
  segBtn: { paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  segSep: { borderLeftWidth: 1, borderLeftColor: C.cover },
  segOn: { backgroundColor: C.cover },
  segText: { fontFamily: F.semibold, fontSize: 14, color: C.cover },
  segTextOn: { color: C.onCover },
  fill: { width: '100%', height: '100%' },
  caption: { fontFamily: F.body, fontSize: 13, color: C.ink3, lineHeight: 18 },
  notesHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notesTitle: { fontFamily: F.serifSemi, fontSize: 17, lineHeight: 24, color: C.ink },
  bulletRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  bulletDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.ink2, marginTop: 8 },
  note: { flex: 1, fontFamily: F.body, fontSize: 14, color: C.ink2, lineHeight: 20 },
  foot: { paddingTop: 12, gap: 6 },
  disclaimer: { fontFamily: F.body, fontSize: 13, color: C.ink2, lineHeight: 19 },
  meta: { fontFamily: F.body, fontSize: 12, color: C.ink3 },
})
