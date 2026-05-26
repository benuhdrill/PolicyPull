import { useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, Image, Alert } from "react-native";
import { useRouter } from "expo-router";
import { login } from "@/lib/auth";
import { useAuth } from "@/lib/AuthContext";
import { COLORS } from "@/constants/config";

export default function LoginScreen() {
  const router = useRouter();
  const { setAuth } = useAuth();
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setLoading(true);
    try {
      const result = await login();
      if (result) {
        setAuth(result.token, result.user);
        router.replace("/(tabs)");
      } else {
        Alert.alert("Login failed", "Please try again.");
      }
    } catch (e) {
      Alert.alert("Error", "Login failed. Check your connection.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <View className="flex-1 bg-brand-700">
      {/* Top decoration */}
      <View className="flex-1 items-center justify-center px-8">
        {/* Logo / wordmark */}
        <View className="mb-2">
          <View className="w-16 h-16 rounded-2xl bg-white/20 items-center justify-center mb-6">
            <Text className="text-white text-3xl font-bold">P</Text>
          </View>
        </View>

        <Text className="text-white text-4xl font-bold tracking-tight">PolicyPull</Text>
        <Text className="text-blue-200 text-base mt-2 text-center">
          Insurance replacement{"\n"}& surrender automation
        </Text>

        {/* Security badge */}
        <View className="flex-row items-center mt-6 bg-white/10 rounded-full px-4 py-2">
          <Text className="text-blue-200 text-xs">🔒  HIPAA-grade security · MFA required</Text>
        </View>
      </View>

      {/* Bottom card */}
      <View className="bg-white rounded-t-3xl px-6 pt-8 pb-12">
        <Text className="text-gray-900 text-xl font-semibold mb-1">Sign in to continue</Text>
        <Text className="text-gray-500 text-sm mb-8">
          Access is restricted to authorized agents only.
        </Text>

        <TouchableOpacity
          onPress={handleLogin}
          disabled={loading}
          className="bg-brand-600 rounded-2xl py-4 items-center flex-row justify-center gap-3"
          style={{ backgroundColor: loading ? "#93c5fd" : COLORS.brand }}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text className="text-white text-base font-semibold">Sign in with Auth0</Text>
          )}
        </TouchableOpacity>

        <Text className="text-gray-400 text-xs text-center mt-6">
          By signing in you agree to the agency's acceptable use policy.{"\n"}
          All actions are audited and logged.
        </Text>
      </View>
    </View>
  );
}
