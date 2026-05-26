import { View, Text, TouchableOpacity, Alert, ScrollView } from "react-native";
import { useAuth } from "@/lib/AuthContext";
import { COLORS } from "@/constants/config";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const { user, logout } = useAuth();

  function handleLogout() {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out", style: "destructive",
        onPress: logout,
      },
    ]);
  }

  const initials = [user?.name?.split(" ")[0]?.[0], user?.name?.split(" ")[1]?.[0]]
    .filter(Boolean).join("").toUpperCase() || "?";

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 20 }}>
        <Text className="text-gray-900 text-xl font-bold mb-6">Settings</Text>

        {/* Profile card */}
        <View className="bg-white rounded-2xl p-5 border border-gray-100 mb-4 flex-row items-center gap-4">
          <View
            className="w-14 h-14 rounded-full items-center justify-center"
            style={{ backgroundColor: COLORS.brand }}
          >
            <Text className="text-white text-xl font-bold">{initials}</Text>
          </View>
          <View className="flex-1">
            <Text className="text-gray-900 font-semibold text-base">{user?.name ?? "Agent"}</Text>
            <Text className="text-gray-400 text-sm mt-0.5">{user?.email ?? ""}</Text>
            <View className="mt-1.5 bg-blue-50 self-start px-2 py-0.5 rounded-full">
              <Text className="text-blue-600 text-xs font-medium">Licensed Agent</Text>
            </View>
          </View>
        </View>

        {/* Info rows */}
        <View className="bg-white rounded-2xl border border-gray-100 mb-4 overflow-hidden">
          <SettingRow label="Account" value={user?.sub ? "Active" : "—"} />
          <SettingRow label="App Version" value="1.0.0" />
          <SettingRow label="Security" value="HIPAA-grade · MFA active" />
        </View>

        {/* Divider label */}
        <Text className="text-gray-400 text-xs font-semibold uppercase tracking-wide ml-1 mb-2">
          Legal
        </Text>
        <View className="bg-white rounded-2xl border border-gray-100 mb-6 overflow-hidden">
          <SettingRow label="Privacy Policy" chevron />
          <SettingRow label="Terms of Service" chevron />
          <SettingRow label="Acceptable Use Policy" chevron />
        </View>

        {/* Sign out */}
        <TouchableOpacity
          onPress={handleLogout}
          className="bg-white rounded-2xl py-4 items-center border border-red-100"
        >
          <Text className="text-red-500 font-semibold">Sign Out</Text>
        </TouchableOpacity>

        <Text className="text-gray-300 text-xs text-center mt-6">
          PolicyPull · All actions are audited and logged.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function SettingRow({ label, value, chevron }: { label: string; value?: string; chevron?: boolean }) {
  return (
    <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-gray-50 last:border-0">
      <Text className="text-gray-900 text-sm">{label}</Text>
      <View className="flex-row items-center gap-1">
        {value && <Text className="text-gray-400 text-sm">{value}</Text>}
        {chevron && <Text className="text-gray-300 text-base">›</Text>}
      </View>
    </View>
  );
}
