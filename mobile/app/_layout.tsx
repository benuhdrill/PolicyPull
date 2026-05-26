import { useEffect } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { AuthProvider, useAuth } from "@/lib/AuthContext";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css";

function RootLayoutNav() {
  const { token, isLoading } = useAuth();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (isLoading) return;
    const inAuth = segments[0] === "(tabs)";
    if (!token && inAuth) {
      router.replace("/login");
    } else if (token && !inAuth) {
      router.replace("/(tabs)");
    }
  }, [token, isLoading, segments]);

  if (isLoading) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen
        name="case/[id]"
        options={{
          headerShown: true,
          headerTitle: "Case Detail",
          headerBackTitle: "Cases",
          headerStyle: { backgroundColor: "#ffffff" },
          headerTintColor: "#2563eb",
        }}
      />
      <Stack.Screen
        name="case/new"
        options={{
          headerShown: true,
          headerTitle: "New Case",
          headerBackTitle: "Cases",
          headerStyle: { backgroundColor: "#ffffff" },
          headerTintColor: "#2563eb",
          presentation: "modal",
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootLayoutNav />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
