import Feather from '@expo/vector-icons/Feather'
import { Tabs } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { ColorValue } from 'react-native'
import { C, F } from '../../theme'

/** Từ React Navigation 8, màu tab có kiểu ColorValue (có thể null) — Feather chỉ nhận chuỗi. */
const tint = (color: ColorValue) => (typeof color === 'string' ? color : C.ink3)

export default function TabsLayout() {
  const insets = useSafeAreaInsets()
  return (
    // thanh tab trên nền giấy, kẻ một đường xanh bìa sổ phía trên
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: C.cover,
      tabBarInactiveTintColor: C.ink3,
      // chiều cao dòng rõ ràng: chữ có dấu tiếng Việt cao hơn mặc định → không đặt thì nhãn bị cắt
      tabBarLabelStyle: { fontFamily: F.semibold, fontSize: 13, lineHeight: 17, flexShrink: 0 },
      tabBarStyle: { backgroundColor: C.paper, borderTopColor: C.cover, borderTopWidth: 1,
        height: 62 + insets.bottom, paddingTop: 6, paddingBottom: 4 + insets.bottom },
      tabBarItemStyle: { paddingVertical: 2 },
      // tab đang mở: nền trang đậm hơn một bậc để khác hẳn tab còn lại (không chỉ dựa vào màu chữ)
      tabBarActiveBackgroundColor: C.paper2,
    }}>
      <Tabs.Screen name="index" options={{
        title: 'Lịch sử',
        tabBarIcon: ({ color }) => <Feather size={21} name="book" color={tint(color)} />,
      }} />
      <Tabs.Screen name="about" options={{
        title: 'Về mô hình',
        tabBarIcon: ({ color }) => <Feather size={21} name="bar-chart-2" color={tint(color)} />,
      }} />
    </Tabs>
  )
}
