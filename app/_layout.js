import { StockNoticeProvider } from "../components/StockNotice";
import { Stack } from "expo-router";

export const unstable_settings = {
  anchor: "index",
};

export default function RootLayout() {
  return (
    <StockNoticeProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade", // login se tabs me smooth transition
        }}
      >
        {/* 1. Login Screen (app/index.js) */}
        <Stack.Screen name="index" />

        {/* 2. Signup Screen (app/signup.js) */}
        <Stack.Screen name="signup" />

        {/* 2. Main App Tabs (app/(tabs)/_layout.js) */}
        <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />

         <Stack.Screen name="profile" />
         <Stack.Screen name="deliveryAddress" />
         <Stack.Screen name="helpsupport" />
         <Stack.Screen name="aboutus" />
      </Stack>
    </StockNoticeProvider>
  );
}