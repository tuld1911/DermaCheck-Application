// Màn chính = Lịch sử: các trang sổ theo ngày, mỗi lần kiểm tra một dòng có con dấu nguy cơ nhỏ.
import Feather from '@expo/vector-icons/Feather'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import type { HistorySummary } from '../../api'
import { PhotoPlate, Stamp } from '../../components/booklet'
import { CaptureButton, useCapture } from '../../components/CaptureSheet'
import { Button, CoverButton, Notice, Screen } from '../../components/Screen'
import { dayLabel, formatTime, useStore } from '../../store'
import { C, F, NUM, RISK } from '../../theme'

/** Nhóm theo ngày (danh sách đã sắp mới → cũ). */
function byDay(items: HistorySummary[]): { day: string; items: HistorySummary[] }[] {
  const groups: { day: string; items: HistorySummary[] }[] = []
  for (const it of items) {
    const day = dayLabel(it.created_at)
    const last = groups[groups.length - 1]
    if (last && last.day === day) last.items.push(it)
    else groups.push({ day, items: [it] })
  }
  return groups
}

/** Các cụm của dòng phụ; dấu "·" đứng cuối cụm trước để dòng mới không bắt đầu bằng dấu chấm. */
function metaParts(h: HistorySummary): { text: string; annot?: boolean }[] {
  return [
    ...(h.page != null ? [{ text: `Trang ${h.page}` }] : []),
    { text: formatTime(h.created_at) },
    { text: `tin cậy ${(h.confidence * 100).toFixed(0)}%` },
    ...(h.uncertain ? [{ text: 'không chắc chắn', annot: true }] : []),
  ]
}

export default function HomeScreen() {
  const router = useRouter()
  const { ready, guideSeen, session, history, historyLoad, historyError, refreshHistory, conn } = useStore()
  const user = session?.user
  const loading = historyLoad === 'loading'
  const [pickError, setPickError] = useState<string | null>(null)
  const { openSheet, sheet } = useCapture(
    ({ uri, lowRes }) => { setPickError(null); router.push({ pathname: '/analyze', params: { uri, lowRes: lowRes ? '1' : '' } }) },
    setPickError,
  )

  // lần đầu đăng nhập trên máy này → hiện hướng dẫn chụp ảnh
  useEffect(() => {
    if (ready && !guideSeen) router.push('/guide')
  }, [ready, guideSeen, router])

  return (
    <Screen cover title="Lịch sử kiểm tra" refreshing={loading} onRefresh={refreshHistory}
      right={<CoverButton icon="user" label={`Tài khoản ${user?.display_name ?? ''}`} onPress={() => router.push('/settings')} />}
      overlay={history.length > 0 ? <>{sheet}<CaptureButton onPress={openSheet} /></> : sheet}>
      {history.length > 0 && (
        <Text style={s.sub}>
          {history.length} lần kiểm tra của {user?.display_name}, lưu trên máy chủ. Kéo xuống để tải lại.
        </Text>
      )}
      {conn === 'down' && (
        <Notice icon="wifi-off" tone="warn" onPress={() => router.push('/settings')}>
          Chưa kết nối được máy chủ phân tích. Chạm để kiểm tra địa chỉ.
        </Notice>
      )}
      {!!pickError && <Notice icon="alert-circle" tone="error">{pickError}</Notice>}

      {historyLoad === 'error' && (
        <View style={s.errorBlock}>
          <Text style={s.errorTitle}>Không tải được lịch sử</Text>
          <Text style={s.text}>{historyError}</Text>
          <Button label="Thử lại" kind="secondary" icon="refresh-cw" onPress={refreshHistory} />
        </View>
      )}

      {history.length === 0 && historyLoad !== 'error' ? (
        <View style={s.empty}>
          {loading ? <Text style={s.text}>Đang tải lịch sử…</Text> : (
            <>
              <Text style={s.emptyTitle}>Sổ còn trống</Text>
              <Text style={s.text}>
                Chụp hoặc chọn ảnh một vùng da để phân tích. Mỗi lần kiểm tra được ghi thành một dòng ở đây, để bạn xem
                lại hoặc theo dõi một vết theo thời gian.
              </Text>
              <Button label="Kiểm tra lần đầu" icon="camera" onPress={openSheet} />
            </>
          )}
        </View>
      ) : (
        byDay(history).map((g) => (
          <View key={g.day}>
            <View style={s.dayRow}>
              <Text style={s.day} accessibilityRole="header">{g.day}</Text>
              <Text style={[s.count, NUM]}>{g.items.length} lần</Text>
            </View>
            <View style={s.entries}>
              {g.items.map((h, i) => (
                <Pressable key={h.id} onPress={() => router.push({ pathname: '/result/[id]', params: { id: h.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${h.display}, ${formatTime(h.created_at)}${h.risk_level ? `, nguy cơ ác tính ${RISK[h.risk_level].word}` : ''}`}
                  style={({ pressed }) => [s.entry, i > 0 && s.entrySep, pressed && s.pressed]}>
                  <PhotoPlate size={56}>
                    {h.thumbnail ? <Image source={{ uri: h.thumbnail }} style={s.fill} /> : null}
                  </PhotoPlate>
                  <View style={s.body}>
                    <Text style={s.verdict} numberOfLines={2}>{h.display}</Text>
                    {/* mỗi cụm một khối liền: chỉ xuống dòng ở dấu "·", không ngắt giữa "tin cậy" */}
                    <View style={s.metaRow}>
                      {metaParts(h).map((part, k, all) => (
                        <Text key={k} style={[s.meta, NUM, part.annot && s.annot]} numberOfLines={1}>
                          {part.text}{k < all.length - 1 ? ' ·' : ''}
                        </Text>
                      ))}
                    </View>
                  </View>
                  {h.risk_level && <Stamp level={h.risk_level} size="sm" />}
                  <Feather name="chevron-right" size={18} color={C.ink3} />
                </Pressable>
              ))}
            </View>
          </View>
        ))
      )}
    </Screen>
  )
}

const s = StyleSheet.create({
  sub: { fontFamily: F.body, fontSize: 14, color: C.ink2, lineHeight: 20, marginTop: -8 },
  text: { fontFamily: F.body, fontSize: 15, color: C.ink2, lineHeight: 22 },
  errorBlock: { gap: 8, padding: 14, borderWidth: 1, borderColor: C.high, backgroundColor: C.sheet },
  errorTitle: { fontFamily: F.serifSemi, fontSize: 18, color: C.high },
  empty: { gap: 12, paddingTop: 16, borderTopWidth: 1, borderTopColor: C.cover },
  emptyTitle: { fontFamily: F.serifBold, fontSize: 22, lineHeight: 30, color: C.ink },
  dayRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingBottom: 6,
    borderBottomWidth: 1, borderBottomColor: C.cover },
  day: { fontFamily: F.serifSemi, fontSize: 18, lineHeight: 25, color: C.ink },
  count: { fontFamily: F.medium, fontSize: 13, color: C.ink3 },
  entries: { backgroundColor: C.sheet, marginHorizontal: -16, borderBottomWidth: 1, borderBottomColor: C.rule },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, minHeight: 80 },
  entrySep: { borderTopWidth: 1, borderTopColor: C.rule },
  pressed: { backgroundColor: C.paper },
  fill: { width: '100%', height: '100%' },
  body: { flex: 1, gap: 2 },
  verdict: { fontFamily: F.serifSemi, fontSize: 17, lineHeight: 24, color: C.ink },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 4 },
  meta: { fontFamily: F.body, fontSize: 13, lineHeight: 18, color: C.ink3 },
  annot: { color: C.annot },
})
