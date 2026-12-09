// Ngôn ngữ "sổ khám bệnh" (mobile): dòng trường in sẵn, con dấu nguy cơ, khung ảnh vuông, logo bìa sổ.
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native'
import type { RiskLevel } from '../api'
import { C, F, NUM, RISK } from '../theme'

/** Dòng chấm nối nhãn với giá trị (borderStyle dotted một cạnh không chạy trên iOS → cắt từ một khung đủ 4 cạnh). */
function Leader() {
  return (
    <View style={s.leaderClip} importantForAccessibility="no">
      <View style={s.leaderDots} />
    </View>
  )
}

/** Một dòng trường như trên trang sổ: nhãn bên trái, giá trị bên phải, nối bằng dòng chấm. */
export function FieldRow({ label, children, strong, valueStyle }: {
  label: string
  children: ReactNode
  strong?: boolean
  valueStyle?: object
}) {
  return (
    <View style={s.row} accessible accessibilityLabel={typeof children === 'string' ? `${label}: ${children}` : undefined}>
      <Text style={[s.label, strong && s.strong]}>{label}</Text>
      <Leader />
      <Text style={[s.value, NUM, strong && s.strong, valueStyle]}>{children}</Text>
    </View>
  )
}

/**
 * Con dấu mức nguy cơ: mực đỏ / cam / xanh, nghiêng −6°.
 * `fresh`: vừa có kết quả → dấu "đóng" xuống trang một lần (bỏ qua khi người dùng bật giảm chuyển động).
 */
export function Stamp({ level, size = 'lg', fresh }: { level: RiskLevel; size?: 'lg' | 'sm'; fresh?: boolean }) {
  const [scale] = useState(() => new Animated.Value(fresh ? 1.12 : 1))
  const [opacity] = useState(() => new Animated.Value(fresh ? 0.35 : 1))
  useEffect(() => {
    if (!fresh) return
    let alive = true
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return
      if (reduce) { scale.setValue(1); opacity.setValue(1); return }
      const ease = Easing.out(Easing.exp)
      Animated.parallel([
        Animated.timing(scale, { toValue: 1, duration: 260, easing: ease, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 260, easing: ease, useNativeDriver: true }),
      ]).start()
    })
    return () => { alive = false }
  }, [fresh, scale, opacity])

  const r = RISK[level]
  const lg = size === 'lg'
  return (
    <Animated.View accessible accessibilityLabel={`Nguy cơ ác tính ${r.word}`}
      style={[lg ? s.stampLg : s.stampSm, { borderColor: r.color, opacity, transform: [{ rotate: '-6deg' }, { scale }] }]}>
      <View style={[lg ? s.innerLg : s.innerSm, { borderColor: r.color }]}>
        <Text style={[lg ? s.topLg : s.topSm, { color: r.color }]}>NGUY CƠ ÁC TÍNH</Text>
        <Text numberOfLines={1} style={[lg ? s.wordLg : s.wordSm, { color: r.color }]}>{r.word.toUpperCase()}</Text>
      </View>
    </Animated.View>
  )
}

/** Khung ảnh vuông, viền mảnh xanh bìa sổ — mọi ảnh cùng tỉ lệ để so theo thời gian. */
export function PhotoPlate({ children, size }: { children?: ReactNode; size?: number }) {
  return <View style={[s.plate, size ? { width: size, height: size } : s.plateFull]}>{children}</View>
}

/** Logo: bìa sổ với nhãn tên dán trên bìa và một chấm tổn thương. `onCover`: đặt trên nền xanh. */
export function BrandMark({ size = 22, onCover = true }: { size?: number; onCover?: boolean }) {
  const u = size / 20
  const body = onCover ? '#f3f6fa' : C.cover
  const label = onCover ? C.cover : '#f3f6fa'
  return (
    <View style={{ width: 18 * u, height: 22 * u, borderRadius: 1.5 * u, backgroundColor: body, alignItems: 'center' }}
      importantForAccessibility="no">
      <View style={{ marginTop: 4 * u, width: 12 * u, height: 7 * u, backgroundColor: label }} />
      <View style={{ marginTop: 3.3 * u, width: 4.4 * u, height: 4.4 * u, borderRadius: 2.2 * u, backgroundColor: C.high }} />
    </View>
  )
}

/** Thanh mực chạy khi đang chờ máy chủ (giảm chuyển động → thanh đứng yên). */
export function InkProgress() {
  const [x] = useState(() => new Animated.Value(0))
  const [still, setStill] = useState(false)
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) { setStill(true); return }
      loop = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1200, easing: Easing.out(Easing.exp), useNativeDriver: true }))
      loop.start()
    })
    return () => loop?.stop()
  }, [x])
  return (
    <View style={s.progress} importantForAccessibility="no">
      <Animated.View style={[s.progressBar, still
        ? { width: '100%', opacity: 0.4 }
        : { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-120, 360] }) }] }]} />
    </View>
  )
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, minHeight: 30, paddingVertical: 3 },
  label: { fontFamily: F.body, fontSize: 15, lineHeight: 21, color: C.ink2 },
  value: { fontFamily: F.body, fontSize: 15, lineHeight: 21, color: C.ink, textAlign: 'right', flexShrink: 1 },
  strong: { fontFamily: F.semibold, color: C.ink },
  leaderClip: { flex: 1, minWidth: 16, height: 1, overflow: 'hidden', marginBottom: 6 },
  leaderDots: { height: 3, borderWidth: 1, borderStyle: 'dotted', borderColor: C.ruleStrong },

  stampLg: { borderWidth: 2, borderRadius: 6, padding: 2, backgroundColor: 'rgba(248,250,252,0.25)' },
  stampSm: { borderWidth: 1.5, borderRadius: 5, padding: 1.5, backgroundColor: C.sheet, width: 100 },
  innerLg: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 6, alignItems: 'center', minWidth: 100 },
  innerSm: { borderWidth: 1, borderRadius: 3, paddingHorizontal: 4, paddingTop: 4, paddingBottom: 3, alignItems: 'center' },
  topLg: { fontFamily: F.semibold, fontSize: 9, letterSpacing: 0.6 },
  topSm: { fontFamily: F.semibold, fontSize: 7, letterSpacing: 0.4 },
  wordLg: { fontFamily: F.serifBold, fontSize: 19, lineHeight: 25, letterSpacing: 0.3 },
  wordSm: { fontFamily: F.serifBold, fontSize: 11.5, lineHeight: 16 },

  plate: { backgroundColor: C.paper2, borderWidth: 1, borderColor: C.cover, overflow: 'hidden' },
  plateFull: { width: '100%', aspectRatio: 1 },

  progress: { width: '100%', height: 3, backgroundColor: C.paper2, overflow: 'hidden' },
  progressBar: { position: 'absolute', top: 0, bottom: 0, width: 120, backgroundColor: C.cover },
})
