import { BeVietnamPro_400Regular, BeVietnamPro_500Medium, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold }
  from '@expo-google-fonts/be-vietnam-pro'
import { NotoSerif_400Regular, NotoSerif_600SemiBold, NotoSerif_700Bold } from '@expo-google-fonts/noto-serif'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { StoreProvider, useStore } from '../store'
import { C, F } from '../theme'

function RootStack() {
  const { ready, session } = useStore()
  if (!ready) return null // chờ đọc phiên đã lưu → tránh nháy màn đăng nhập
  const signedIn = !!session
  return (
    // mọi thanh trên cùng là bìa sổ xanh; nội dung là trang giấy
    <Stack screenOptions={{
      headerTitleStyle: { fontFamily: F.serifSemi, fontSize: 18, color: C.onCover },
      headerTintColor: C.onCover,
      headerStyle: { backgroundColor: C.cover },
      headerShadowVisible: false,
      headerBackButtonDisplayMode: 'minimal',
      contentStyle: { backgroundColor: C.paper },
    }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="analyze" options={{ title: 'Kiểm tra vùng da' }} />
        <Stack.Screen name="result/[id]" options={{ title: 'Kết quả đã lưu' }} />
        <Stack.Screen name="guide" options={{ title: 'Cách chụp ảnh', presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      {/* cần được cả khi chưa đăng nhập: đổi địa chỉ máy chủ trước khi đăng nhập */}
      <Stack.Screen name="settings" options={{ title: 'Tài khoản và máy chủ', presentation: 'modal' }} />
    </Stack>
  )
}

export default function RootLayout() {
  const [loaded] = useFonts({
    BeVietnamPro_400Regular, BeVietnamPro_500Medium, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold,
    NotoSerif_400Regular, NotoSerif_600SemiBold, NotoSerif_700Bold,
  })
  if (!loaded) return null
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="light" />
        <RootStack />
      </StoreProvider>
    </SafeAreaProvider>
  )
}
