import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, RefreshControl,
  TouchableOpacity, ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/lib/AuthContext";
import { getCases, Case } from "@/lib/api";
import { STATUS_COLORS, STATUS_LABELS, COLORS } from "@/constants/config";
import { SafeAreaView } from "react-native-safe-area-context";

interface Stats {
  active: number;
  pendingReview: number;
  submittedThisMonth: number;
}

export default function DashboardScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [cases, setCases] = useState<Case[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try {
      const data = await getCases();
      setCases(data);
    } catch {}
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const stats: Stats = {
    active: cases.filter(c => !["COMPLETE","REJECTED","SUBMITTED"].includes(c.status)).length,
    pendingReview: cases.filter(c => c.status === "READY_FOR_REVIEW").length,
    submittedThisMonth: cases.filter(c => {
      if (c.status !== "SUBMITTED") return false;
      const d = new Date(c.updatedAt);
      const now = new Date();
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length,
  };

  const recentCases = [...cases]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 5);

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      <ScrollView
        className="flex-1"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
      >
        {/* Header */}
        <View className="bg-brand-700 px-5 pt-4 pb-10">
          <Text className="text-blue-200 text-sm">Good morning,</Text>
          <Text className="text-white text-2xl font-bold mt-0.5">
            {user?.name?.split(" ")[0] ?? "Agent"}
          </Text>
          <Text className="text-blue-300 text-xs mt-1">PolicyPull · {new Date().toLocaleDateString()}</Text>
        </View>

        {/* Stats cards — overlapping header */}
        <View className="px-4 -mt-6">
          <View className="flex-row gap-3">
            <StatCard label="Active Cases" value={stats.active} color={COLORS.brand} />
            <StatCard label="Pending Review" value={stats.pendingReview} color={COLORS.warning} urgent={stats.pendingReview > 0} />
            <StatCard label="Submitted" value={stats.submittedThisMonth} color={COLORS.success} />
          </View>
        </View>

        {/* Quick actions */}
        <View className="px-4 mt-6">
          <TouchableOpacity
            onPress={() => router.push("/case/new")}
            className="bg-brand-600 rounded-2xl py-4 items-center"
            style={{ backgroundColor: COLORS.brand }}
          >
            <Text className="text-white font-semibold text-base">+ New Case</Text>
          </TouchableOpacity>
        </View>

        {/* Recent cases */}
        <View className="px-4 mt-6 mb-8">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-gray-900 font-semibold text-base">Recent Cases</Text>
            <TouchableOpacity onPress={() => router.push("/(tabs)/cases")}>
              <Text className="text-brand-600 text-sm font-medium" style={{ color: COLORS.brand }}>
                View all
              </Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator color={COLORS.brand} className="mt-8" />
          ) : recentCases.length === 0 ? (
            <View className="bg-white rounded-2xl p-8 items-center border border-gray-100">
              <Text className="text-gray-400 text-sm">No cases yet</Text>
              <Text className="text-gray-300 text-xs mt-1">Create your first case above</Text>
            </View>
          ) : (
            <View className="gap-2">
              {recentCases.map(c => (
                <CaseRow key={c.id} case={c} onPress={() => router.push(`/case/${c.id}`)} />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatCard({ label, value, color, urgent }: {
  label: string; value: number; color: string; urgent?: boolean;
}) {
  return (
    <View
      className="flex-1 bg-white rounded-2xl p-4 items-center shadow-sm border border-gray-100"
      style={urgent ? { borderColor: color, borderWidth: 1.5 } : {}}
    >
      <Text className="text-2xl font-bold" style={{ color }}>{value}</Text>
      <Text className="text-gray-500 text-xs text-center mt-1 leading-4">{label}</Text>
    </View>
  );
}

function CaseRow({ case: c, onPress }: { case: Case; onPress: () => void }) {
  const statusColor = STATUS_COLORS[c.status] ?? COLORS.gray400;
  const statusLabel = STATUS_LABELS[c.status] ?? c.status;

  return (
    <TouchableOpacity
      onPress={onPress}
      className="bg-white rounded-2xl p-4 border border-gray-100 flex-row items-center gap-3"
    >
      <View
        className="w-10 h-10 rounded-xl items-center justify-center"
        style={{ backgroundColor: statusColor + "15" }}
      >
        <Text style={{ color: statusColor, fontSize: 18 }}>📋</Text>
      </View>
      <View className="flex-1">
        <Text className="text-gray-900 font-semibold text-sm">
          {c.client.firstName} {c.client.lastName}
        </Text>
        <Text className="text-gray-400 text-xs mt-0.5">{c.caseNumber} · {c.carrier?.name ?? "No carrier"}</Text>
      </View>
      <View className="items-end gap-1">
        <View className="px-2 py-0.5 rounded-full" style={{ backgroundColor: statusColor + "20" }}>
          <Text className="text-xs font-semibold" style={{ color: statusColor }}>{statusLabel}</Text>
        </View>
        <Text className="text-gray-300 text-xs">›</Text>
      </View>
    </TouchableOpacity>
  );
}
