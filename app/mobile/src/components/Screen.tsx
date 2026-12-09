// Thành phần dùng chung: khung màn hình (thanh bìa sổ cho màn chính), mục trang, nút, ô nhập, thông báo.
import Feather from '@expo/vector-icons/Feather'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import type { TextInputProps } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { C, F } from '../theme'
import { BrandMark } from './booklet'

export type IconName = keyof typeof Feather.glyphMap

interface ScreenProps {
  /** Tiêu đề trang (chữ serif), nằm đầu nội dung. */
  title?: string
  /** Thanh bìa sổ phía trên với logo — cho các màn trong thanh tab (không có header của Stack). */
  cover?: boolean
  /** Nút bên phải thanh bìa sổ. */
  right?: ReactNode
  refreshing?: boolean
  onRefresh?: () => void
  /** Phần tử nổi phía trên nội dung cuộn (vd nút kiểm tra) — nội dung được chừa chỗ bên dưới. */
  overlay?: ReactNode
  children: ReactNode
}

export function Screen({ title, cover, right, refreshing, onRefresh, overlay, children }: ScreenProps) {
  const insets = useSafeAreaInsets()
  return (
    <View style={s.root}>
      {cover && (
        <View style={[s.cover, { paddingTop: insets.top }]}>
          <View style={s.coverRow}>
            <View style={s.brand} accessibilityRole="header" accessibilityLabel="DermaCheck">
              <BrandMark size={20} />
              <Text style={s.brandWord}>DermaCheck</Text>
            </View>
            {right}
          </View>
        </View>
      )}
      <ScrollView contentContainerStyle={[s.scroll, !!overlay && s.scrollOverlay]} keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={C.cover} /> : undefined}>
        {!!title && <Text style={s.title} accessibilityRole="header">{title}</Text>}
        {children}
      </ScrollView>
      {overlay}
    </View>
  )
}

/** Nút tròn trên thanh bìa sổ. */
export function CoverButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => [s.coverBtn, pressed && { opacity: 0.7 }]}>
      <Feather name={icon} size={21} color={C.onCover} />
    </Pressable>
  )
}

/** Một mục trên trang sổ: đường kẻ xanh phía trên, tiêu đề serif. Không phải thẻ nổi. */
export function Section({ title, children, style }: { title?: string; children: ReactNode; style?: object }) {
  return (
    <View style={[s.section, style]}>
      {!!title && <Text style={s.sectionTitle} accessibilityRole="header">{title}</Text>}
      {children}
    </View>
  )
}

type Kind = 'primary' | 'secondary' | 'quiet' | 'danger'

export function Button({ label, onPress, kind = 'primary', icon, busy, disabled, style }: {
  label: string
  onPress: () => void
  kind?: Kind
  icon?: IconName
  busy?: boolean
  disabled?: boolean
  style?: object
}) {
  const fg = kind === 'primary' ? C.onCover : kind === 'danger' ? C.high : C.cover
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={({ pressed }) => [s.btn, s[kind], (disabled || busy) && s.dim, pressed && s[`${kind}Pressed`], style]}>
      {busy ? <ActivityIndicator color={fg} /> : (
        <>
          {icon && <Feather name={icon} size={18} color={fg} />}
          <Text style={[s.btnText, { color: fg }]}>{label}</Text>
        </>
      )}
    </Pressable>
  )
}

export function Field({ label, hint, secure, ...input }: TextInputProps & { label: string; hint?: string; secure?: boolean }) {
  const [shown, setShown] = useState(false)
  const [focus, setFocus] = useState(false)
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <View style={[s.inputWrap, focus && s.inputFocus]}>
        <TextInput placeholderTextColor={C.ink3} autoCapitalize="none" autoCorrect={false} selectionColor={C.cover}
          {...input} secureTextEntry={secure && !shown} accessibilityLabel={label}
          onFocus={(e) => { setFocus(true); input.onFocus?.(e) }} onBlur={(e) => { setFocus(false); input.onBlur?.(e) }}
          style={[s.input, input.style]} />
        {secure && (
          <Pressable onPress={() => setShown((v) => !v)} hitSlop={10} accessibilityRole="button"
            accessibilityLabel={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} style={s.eye}>
            <Feather name={shown ? 'eye-off' : 'eye'} size={19} color={C.ink2} />
          </Pressable>
        )}
      </View>
      {!!hint && <Text style={s.hint}>{hint}</Text>}
    </View>
  )
}

/** Thông báo một dòng có biểu tượng; `tone` quyết định màu viền 1px và biểu tượng. */
export function Notice({ icon, tone = 'neutral', children, onPress }: {
  icon: IconName
  tone?: 'neutral' | 'warn' | 'error'
  children: ReactNode
  onPress?: () => void
}) {
  const color = tone === 'warn' ? C.medium : tone === 'error' ? C.high : C.ink2
  const body = (
    <View style={[s.notice, { borderColor: tone === 'neutral' ? C.ruleStrong : color }]}>
      <Feather name={icon} size={18} color={color} style={{ marginTop: 1 }} />
      <Text style={s.noticeText}>{children}</Text>
    </View>
  )
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button">{body}</Pressable> : body
}

/** Vùng an toàn cho màn không có thanh bìa sổ và không có header (vd đăng nhập). */
export { SafeAreaView }

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.paper },
  cover: { backgroundColor: C.cover },
  coverRow: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 6 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandWord: { fontFamily: F.serifBold, fontSize: 19, color: C.onCover },
  coverBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 16, paddingTop: 20, paddingBottom: 40, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' },
  scrollOverlay: { paddingBottom: 110 },
  title: { fontFamily: F.serifBold, fontSize: 28, lineHeight: 36, color: C.ink },
  section: { borderTopWidth: 1, borderTopColor: C.cover, paddingTop: 12, gap: 8 },
  sectionTitle: { fontFamily: F.serifSemi, fontSize: 19, lineHeight: 26, color: C.ink, marginBottom: 2 },
  btn: { flexDirection: 'row', gap: 8, minHeight: 48, paddingHorizontal: 18, borderRadius: 4,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  primary: { backgroundColor: C.cover, borderColor: C.cover },
  primaryPressed: { backgroundColor: C.coverDeep },
  secondary: { backgroundColor: C.sheet, borderColor: C.cover },
  secondaryPressed: { backgroundColor: C.paper2 },
  quiet: { backgroundColor: 'transparent', borderColor: 'transparent' },
  quietPressed: { backgroundColor: C.paper2 },
  danger: { backgroundColor: 'transparent', borderColor: C.high },
  dangerPressed: { backgroundColor: '#f6e6e4' },
  btnText: { fontFamily: F.semibold, fontSize: 16 },
  dim: { opacity: 0.5 },
  field: { gap: 6 },
  fieldLabel: { fontFamily: F.semibold, fontSize: 14, color: C.ink2 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.ruleStrong,
    borderRadius: 4, backgroundColor: '#fff' },
  inputFocus: { borderColor: C.cover, borderWidth: 2, margin: -1 },
  // web: khung ngoài đã đổi viền khi focus → bỏ viền focus mặc định của trình duyệt bên trong
  input: { flex: 1, fontFamily: F.body, fontSize: 16, color: C.ink, paddingHorizontal: 12, paddingVertical: 12,
    ...(Platform.OS === 'web' ? { outlineWidth: 0 } : null) },
  eye: { paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  hint: { fontFamily: F.body, fontSize: 13, color: C.ink3, lineHeight: 18 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderWidth: 1, borderRadius: 4, backgroundColor: C.sheet },
  noticeText: { flex: 1, fontFamily: F.body, fontSize: 14, color: C.ink, lineHeight: 20 },
})
