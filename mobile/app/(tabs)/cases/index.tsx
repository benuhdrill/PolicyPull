import { useEffect, useState, useCallback } from "react";
import {
  View, Text, ScrollView, RefreshControl,
  TouchableOpacity, ActivityIndicator, TextInput,
} from "react-native";
import { useRouter } from "expo-router";
import { getCases, Case } from "@/lib/api";
import { STATUS_COLORS, STATUS_LABELS, COLORS } from "@/constants/config";
import { SafeAreaView } from "react-native-safe-area-context";

const ALL_STATUSES = [
  "INTAKE", "DOCUMENTS_PENDING", "DOCUMENTS_RECEIVED",
  "READY_FOR_REVIEW", "APPROVED", "SUBMITTED", "COMPLETE", "REJECTED",
] as const;

const FILTER_TABS = [
  { label: "All", value: null },
  { label: "Active", value: "active" },
  { label: "Review", value: "READY_FOR_REVIEW" },
  { label: "Done", value: "done" },
] as const;

type FilterValue = typeof FILTER_TABS[number]["value"];

export default function CasesScreen() {
  const router = useRouter();
  const [cases, setCases] = useState<Case[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterValue>(null);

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

  const filtered = cases.filter(c => {
    const matchSearch = search.trim() === "" || (
      `${c.client.firstName} ${c.client.lastName}`.toLowerCase().includes(search.toLowerCase()) ||
      c.caseNumber.toLowerCase().includes(search.toLowerCase()) ||
      (c.carrier?.name ?? "").toLowerCase().includes(search.toLowerCase())
    );

    let matchFilter = true;
    if (filter === "active") {
      matchFilter = !["COMPLETE", "REJECTED", "SUBMITTED"].includes(c.status);
    } else if (filter === "done") {
      matchFilter = ["COMPLETE", "REJECTED", "SUBMITTED"].includes(c.status);
    } else if (filter) {
      matchFilter = c.status === filter;
    }

    return matchSearch && matchFilter;
  });

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      {/* Header */}
      <View className="bg-white px-5 pt-4 pb-3 border-b border-gray-100">
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-gray-900 text-xl font-bold">Cases</Text>
          <TouchableOpacity
            onPress={() => router.push("/case/new")}
            className="rounded-full px-4 py-2"
            style={{ backgroundColor: COLORS.brand }}
          >
            <Text className="text-white text-sm font-semibold">+ New</Text>
          </TouchableOpacity>
        </View>

        {/* Search */}
        <View className="bg-gray-100 rounded-xl px-3 py-2 flex-row items-center gap-2">
          <Text className="text-gray-400">🔍</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search cases..."
            placeholderTextColor="#9ca3af"
            className="flex-1 text-gray-900 text-sm"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")}>
              <Text className="text-gray-400 text-xs">✕</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Filter tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-3 -mx-1">
          {FILTER_TABS.map(tab => (
            <TouchableOpacity
              key={String(tab.value)}
              onPress={() => setFilter(tab.value)}
              className="mx-1 px-3 py-1.5 rounded-full"
              style={{
                backgroundColor: filter === tab.value ? COLORS.brand : "#f3f4f6",
              }}
            >
              <Text
                className="text-sm font-medium"
                style={{ color: filter === tab.value ? "#ffffff" : "#6b7280" }}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* List */}
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={COLORS.brand} />
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
        >
          {filtered.length === 0 ? (
            <View className="items-center py-16">
              <Text className="text-4xl mb-3">📋</Text>
              <Text className="text-gray-500 font-medium">No cases found</Text>
              {search.length > 0 && (
                <Text className="text-gray-400 text-sm mt-1">Try a different search</Text>
              )}
            </View>
          ) : (
            <View className="gap-2">
              {filtered.map(c => (
                <CaseCard
                  key={c.id}
                  case={c}
                  onPress={() => router.push(`/case/${c.id}`)}
                />
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function CaseCard({ case: c, onPress }: { case: Case; onPress: () => void }) {
  const statusColor = STATUS_COLORS[c.status] ?? COLORS.gray400;
  const statusLabel = STATUS_LABELS[c.status] ?? c.status;
  const updated = new Date(c.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <TouchableOpacity
      onPress={onPress}
      className="bg-white rounded-2xl p-4 border border-gray-100"
    >
      <View className="flex-row items-start justify-between">
        <View className="flex-1 mr-3">
          <Text className="text-gray-900 font-semibold text-base">
            {c.client.firstName} {c.client.lastName}
          </Text>
          <Text className="text-gray-400 text-xs mt-0.5">
            {c.caseNumber} · {c.carrier?.name ?? "No carrier"}
          </Text>
        </View>
        <View className="px-2 py-1 rounded-full" style={{ backgroundColor: statusColor + "20" }}>
          <Text className="text-xs font-semibold" style={{ color: statusColor }}>{statusLabel}</Text>
        </View>
      </View>

      <View className="flex-row items-center mt-3 gap-4">
        <Text className="text-gray-400 text-xs">Updated {updated}</Text>
        {c.client.email && (
          <Text className="text-gray-300 text-xs flex-1" numberOfLines={1}>{c.client.email}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}
