// Phân tích một ảnh vừa chụp/chọn: gửi ngay khi mở màn, hiện phiếu kết quả (đã lưu vào lịch sử).
import Feather from '@expo/vector-icons/Feather'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import { ApiError } from '../api'
import type { PredictResult } from '../api'
import { InkProgress, PhotoPlate } from '../components/booklet'
import { useCapture } from '../components/CaptureSheet'
import { ResultCard } from '../components/ResultCard'
import { Button, Notice, Screen } from '../components/Screen'
import { useStore } from '../store'
import { C, F } from '../theme'

export default function AnalyzeScreen() {
  const router = useRouter()
  const { uri, lowRes } = useLocalSearchParams<{ uri: string; lowRes?: string }>()
  const { analyze, model, session } = useStore()
  const [result, setResult] = useState<PredictResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const busy = !result && !error

  useEffect(() => {
    if (!uri) return
    let alive = true
    analyze(uri)
      .then((r) => { if (alive) setResult(r) })
      .catch((e) => { if (alive) setError(e instanceof ApiError ? e.message : 'Đã có lỗi không xác định.') })
    return () => { alive = false }
    // chỉ chạy lại khi đổi ảnh hoặc bấm "Thử lại" (analyze đổi danh tính mỗi khi lịch sử cập nhật)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri, attempt])

  const { openSheet, sheet } = useCapture(
    (p) => { setResult(null); setError(null); router.setParams({ uri: p.uri, lowRes: p.lowRes ? '1' : '' }) },
    (msg) => { setResult(null); setError(msg) },
  )

  // số trang cố định do máy chủ cấp khi lưu
  const page = result?.history?.page ?? null

  function retry() {
    setError(null)
    setAttempt((n) => n + 1)
  }

  function done() {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  if (!uri) {
    return (
      <Screen>
        <Text style={s.text}>Chưa có ảnh để phân tích.</Text>
        <Button label="Chọn ảnh" icon="camera" onPress={openSheet} />
        {sheet}
      </Screen>
    )
  }

  return (
    <Screen overlay={sheet}>
      {/* đã có kết quả → ảnh thu về khung nhỏ để kết luận và con dấu nằm trong màn hình đầu */}
      {result ? (
        <View style={s.compact}>
          <PhotoPlate size={72}><Image source={{ uri }} style={s.fill} accessibilityLabel="Ảnh đã phân tích" /></PhotoPlate>
          {result.history && (
            <View style={s.saved}>
              <Feather name="check" size={16} color={C.low} />
              <Text style={s.savedText}>Đã ghi vào lịch sử của {session?.user.display_name}</Text>
            </View>
          )}
        </View>
      ) : (
        <PhotoPlate><Image source={{ uri }} style={s.fill} accessibilityLabel="Ảnh đang phân tích" /></PhotoPlate>
      )}

      {lowRes === '1' && (
        <Notice icon="alert-triangle" tone="warn">
          Ảnh có độ phân giải thấp nên kết quả có thể kém tin cậy. Hãy chụp gần và rõ nét hơn.
        </Notice>
      )}

      {busy && (
        <View style={s.busy} accessibilityLiveRegion="polite">
          <InkProgress />
          <Text style={s.text}>Đang phân tích ảnh…</Text>
        </View>
      )}

      {!!error && (
        <>
          <View style={s.errorBlock}>
            <Text style={s.errorTitle}>Chưa phân tích được</Text>
            <Text style={s.text}>{error}</Text>
          </View>
          <View style={s.row}>
            <Button label="Thử lại" icon="refresh-cw" onPress={retry} style={s.flex} />
            <Button label="Ảnh khác" kind="secondary" icon="image" onPress={openSheet} style={s.flex} />
          </View>
        </>
      )}

      {result && (
        <>
          <ResultCard result={result} architecture={model?.architecture} createdAt={result.history?.created_at} fresh page={page} />
          <Button label="Về lịch sử" icon="book" onPress={done} />
          <Button label="Kiểm tra vùng da khác" kind="secondary" icon="camera" onPress={openSheet} />
        </>
      )}
    </Screen>
  )
}

const s = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  text: { fontFamily: F.body, fontSize: 15, color: C.ink2, lineHeight: 22 },
  compact: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  saved: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  savedText: { flex: 1, fontFamily: F.medium, fontSize: 14, color: C.low, lineHeight: 20 },
  busy: { gap: 10, paddingVertical: 8 },
  errorBlock: { gap: 6, padding: 14, borderWidth: 1, borderColor: C.high, backgroundColor: C.sheet },
  errorTitle: { fontFamily: F.serifSemi, fontSize: 18, color: C.high },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
})
