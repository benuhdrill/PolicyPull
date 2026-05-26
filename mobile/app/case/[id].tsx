import { useEffect, useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert, RefreshControl,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getCase, CaseDetail, approveCase, rejectCase, addNote, approveForm, sendFax } from "@/lib/api";
import { STATUS_COLORS, STATUS_LABELS, COLORS } from "@/constants/config";
import { SafeAreaView } from "react-native-safe-area-context";

const TABS = ["Overview", "Documents", "Forms", "Timeline"] as const;
type Tab = typeof TABS[number];

export default function CaseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [caseData, setCaseData] = useState<CaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("Overview");

  async function load() {
    try {
      const data = await getCase(id);
      setCaseData(data);
    } catch (e) {
      Alert.alert("Error", "Failed to load case.");
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, [id]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator color={COLORS.brand} />
      </View>
    );
  }

  if (!caseData) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <Text className="text-gray-500">Case not found.</Text>
      </View>
    );
  }

  const statusColor = STATUS_COLORS[caseData.status] ?? COLORS.gray400;
  const statusLabel = STATUS_LABELS[caseData.status] ?? caseData.status;

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["bottom"]}>
      {/* Case header */}
      <View className="px-5 pt-4 pb-3 border-b border-gray-100">
        <View className="flex-row items-start justify-between">
          <View className="flex-1">
            <Text className="text-gray-900 text-xl font-bold">
              {caseData.client.firstName} {caseData.client.lastName}
            </Text>
            <Text className="text-gray-400 text-sm mt-0.5">
              {caseData.caseNumber} · {caseData.carrier?.name ?? "No carrier"}
            </Text>
          </View>
          <View className="px-3 py-1.5 rounded-full" style={{ backgroundColor: statusColor + "20" }}>
            <Text className="text-sm font-semibold" style={{ color: statusColor }}>{statusLabel}</Text>
          </View>
        </View>

        {/* Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-3 -mx-1">
          {TABS.map(tab => (
            <TouchableOpacity
              key={tab}
              onPress={() => setActiveTab(tab)}
              className="mx-1 px-3 py-1.5 rounded-full"
              style={{ backgroundColor: activeTab === tab ? COLORS.brand : "#f3f4f6" }}
            >
              <Text
                className="text-sm font-medium"
                style={{ color: activeTab === tab ? "#ffffff" : "#6b7280" }}
              >
                {tab}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
      >
        {activeTab === "Overview" && <OverviewTab caseData={caseData} onReload={load} />}
        {activeTab === "Documents" && <DocumentsTab caseData={caseData} />}
        {activeTab === "Forms" && <FormsTab caseData={caseData} onReload={load} />}
        {activeTab === "Timeline" && <TimelineTab caseData={caseData} onReload={load} />}
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Overview Tab ──────────────────────────────────────────────────────────────

function OverviewTab({ caseData, onReload }: { caseData: CaseDetail; onReload: () => void }) {
  const c = caseData;

  async function handleApprove() {
    Alert.alert("Approve Case", "Mark this case as approved for submission?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Approve", style: "default",
        onPress: async () => {
          try {
            await approveCase(c.id);
            onReload();
          } catch (e) {
            Alert.alert("Error", "Could not approve case.");
          }
        },
      },
    ]);
  }

  async function handleReject() {
    Alert.prompt(
      "Reject Case",
      "Enter a reason for rejection:",
      async (reason) => {
        if (!reason?.trim()) return;
        try {
          await rejectCase(c.id, reason);
          onReload();
        } catch (e) {
          Alert.alert("Error", "Could not reject case.");
        }
      },
      "plain-text"
    );
  }

  return (
    <View className="gap-4">
      <InfoSection title="Client">
        <InfoRow label="Name" value={`${c.client.firstName} ${c.client.lastName}`} />
        {c.client.email && <InfoRow label="Email" value={c.client.email} />}
        {c.client.phone && <InfoRow label="Phone" value={c.client.phone} />}
        {c.client.ssnLast4 && <InfoRow label="SSN" value={`···· ${c.client.ssnLast4}`} />}
        {(c.client.city || c.client.state) && (
          <InfoRow label="Location" value={[c.client.city, c.client.state].filter(Boolean).join(", ")} />
        )}
      </InfoSection>

      <InfoSection title="Policy">
        <InfoRow label="Carrier" value={c.carrier?.name ?? "—"} />
        {c.existingPolicyNumber && <InfoRow label="Existing Policy #" value={c.existingPolicyNumber} />}
        {c.existingPolicyType && <InfoRow label="Policy Type" value={c.existingPolicyType} />}
        {c.existingPolicyAmount && <InfoRow label="Amount" value={`$${c.existingPolicyAmount}`} />}
        {c.newPolicyNumber && <InfoRow label="New Policy #" value={c.newPolicyNumber} />}
        {c.dueDate && (
          <InfoRow
            label="Due Date"
            value={new Date(c.dueDate).toLocaleDateString()}
          />
        )}
      </InfoSection>

      <InfoSection title="Agent">
        <InfoRow label="Assigned To" value={`${c.agent.firstName} ${c.agent.lastName}`} />
      </InfoSection>

      {c.rejectionReason && (
        <View className="bg-red-50 rounded-2xl p-4 border border-red-100">
          <Text className="text-red-600 font-semibold text-sm mb-1">Rejection Reason</Text>
          <Text className="text-red-500 text-sm">{c.rejectionReason}</Text>
        </View>
      )}

      {c.status === "READY_FOR_REVIEW" && (
        <View className="flex-row gap-3 mt-2">
          <TouchableOpacity
            onPress={handleReject}
            className="flex-1 py-3 rounded-2xl items-center border border-red-200"
          >
            <Text className="text-red-500 font-semibold">Reject</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleApprove}
            className="flex-1 py-3 rounded-2xl items-center"
            style={{ backgroundColor: COLORS.success }}
          >
            <Text className="text-white font-semibold">Approve</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

// ─── Documents Tab ──────────────────────────────────────────────────────────────

function DocumentsTab({ caseData }: { caseData: CaseDetail }) {
  const docs = caseData.documents;

  if (docs.length === 0) {
    return (
      <View className="items-center py-16">
        <Text className="text-4xl mb-3">📄</Text>
        <Text className="text-gray-500 font-medium">No documents yet</Text>
        <Text className="text-gray-400 text-sm mt-1">Documents are uploaded via the web portal</Text>
      </View>
    );
  }

  return (
    <View className="gap-2">
      {docs.map(doc => (
        <View key={doc.id} className="bg-white rounded-2xl p-4 border border-gray-100 flex-row items-center gap-3">
          <View className="w-10 h-10 rounded-xl bg-blue-50 items-center justify-center">
            <Text style={{ fontSize: 20 }}>📄</Text>
          </View>
          <View className="flex-1">
            <Text className="text-gray-900 font-medium text-sm" numberOfLines={1}>{doc.fileName}</Text>
            <Text className="text-gray-400 text-xs mt-0.5">
              {(doc.fileSize / 1024).toFixed(0)} KB · {new Date(doc.createdAt).toLocaleDateString()}
            </Text>
          </View>
          <StatusPill status={doc.status} />
        </View>
      ))}
    </View>
  );
}

// ─── Forms Tab ─────────────────────────────────────────────────────────────────

function FormsTab({ caseData, onReload }: { caseData: CaseDetail; onReload: () => void }) {
  const forms = caseData.formSubmissions;

  if (forms.length === 0) {
    return (
      <View className="items-center py-16">
        <Text className="text-4xl mb-3">📋</Text>
        <Text className="text-gray-500 font-medium">No forms yet</Text>
        <Text className="text-gray-400 text-sm mt-1">Forms are created via the web portal</Text>
      </View>
    );
  }

  return (
    <View className="gap-3">
      {forms.map(form => (
        <FormCard key={form.id} form={form} onReload={onReload} />
      ))}
    </View>
  );
}

function FormCard({
  form,
  onReload,
}: {
  form: CaseDetail["formSubmissions"][number];
  onReload: () => void;
}) {
  const statusColor = STATUS_COLORS[form.status] ?? COLORS.gray400;
  const [sending, setSending] = useState(false);

  async function handleApprove() {
    try {
      await approveForm(form.id);
      onReload();
    } catch {
      Alert.alert("Error", "Could not approve form.");
    }
  }

  async function handleFax() {
    Alert.alert(
      "Send Fax",
      `Send to ${form.faxNumber ?? form.carrier?.faxNumber ?? "—"}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Send", style: "default",
          onPress: async () => {
            setSending(true);
            try {
              await sendFax(form.id);
              onReload();
            } catch (e) {
              Alert.alert("Error", "Could not send fax.");
            } finally {
              setSending(false);
            }
          },
        },
      ]
    );
  }

  return (
    <View className="bg-white rounded-2xl p-4 border border-gray-100">
      <View className="flex-row items-start justify-between">
        <View className="flex-1 mr-3">
          <Text className="text-gray-900 font-semibold text-sm">
            {form.carrierForm?.name ?? "Unknown Form"}
          </Text>
          <Text className="text-gray-400 text-xs mt-0.5">
            {form.carrier?.name ?? "—"}
            {form.carrierForm?.version ? ` v${form.carrierForm.version}` : ""}
          </Text>
        </View>
        <View className="px-2 py-0.5 rounded-full" style={{ backgroundColor: statusColor + "20" }}>
          <Text className="text-xs font-semibold" style={{ color: statusColor }}>
            {STATUS_LABELS[form.status] ?? form.status}
          </Text>
        </View>
      </View>

      {form.approvedBy && (
        <Text className="text-gray-400 text-xs mt-2">
          Approved by {form.approvedBy.firstName} {form.approvedBy.lastName}
          {form.approvedAt ? ` · ${new Date(form.approvedAt).toLocaleDateString()}` : ""}
        </Text>
      )}

      {form.faxStatus && (
        <Text className="text-gray-400 text-xs mt-1">
          Fax: {form.faxStatus}{form.faxNumber ? ` → ${form.faxNumber}` : ""}
        </Text>
      )}

      <View className="flex-row gap-2 mt-3">
        {form.status === "DRAFT" && (
          <TouchableOpacity
            onPress={handleApprove}
            className="flex-1 py-2 rounded-xl items-center"
            style={{ backgroundColor: COLORS.success }}
          >
            <Text className="text-white text-sm font-semibold">Approve</Text>
          </TouchableOpacity>
        )}
        {form.status === "APPROVED" && (
          <TouchableOpacity
            onPress={handleFax}
            disabled={sending}
            className="flex-1 py-2 rounded-xl items-center"
            style={{ backgroundColor: sending ? "#93c5fd" : COLORS.brand }}
          >
            {sending ? (
              <ActivityIndicator color="white" size="small" />
            ) : (
              <Text className="text-white text-sm font-semibold">Send Fax</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// ─── Timeline Tab ──────────────────────────────────────────────────────────────

function TimelineTab({ caseData, onReload }: { caseData: CaseDetail; onReload: () => void }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleAddNote() {
    Alert.prompt(
      "Add Note",
      "Enter your note:",
      async (text) => {
        if (!text?.trim()) return;
        setSaving(true);
        try {
          await addNote(caseData.id, text);
          onReload();
        } catch {
          Alert.alert("Error", "Could not save note.");
        } finally {
          setSaving(false);
        }
      },
      "plain-text"
    );
  }

  const items = [
    ...caseData.events.map(e => ({
      id: e.id,
      type: "event" as const,
      title: e.title,
      description: e.description,
      actor: e.actor ? `${e.actor.firstName} ${e.actor.lastName}` : null,
      date: e.createdAt,
    })),
    ...caseData.notes.map(n => ({
      id: n.id,
      type: "note" as const,
      title: "Note",
      description: n.content,
      actor: `${n.author.firstName} ${n.author.lastName}`,
      date: n.createdAt,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <View className="gap-3">
      <TouchableOpacity
        onPress={handleAddNote}
        disabled={saving}
        className="py-3 rounded-2xl items-center border border-dashed border-gray-300"
      >
        <Text className="text-gray-500 font-medium">+ Add Note</Text>
      </TouchableOpacity>

      {items.length === 0 ? (
        <View className="items-center py-8">
          <Text className="text-gray-400 text-sm">No activity yet</Text>
        </View>
      ) : (
        items.map(item => (
          <View key={item.id} className="flex-row gap-3">
            <View className="items-center">
              <View
                className="w-8 h-8 rounded-full items-center justify-center"
                style={{ backgroundColor: item.type === "note" ? "#fef3c7" : "#eff6ff" }}
              >
                <Text style={{ fontSize: 14 }}>{item.type === "note" ? "💬" : "⚡"}</Text>
              </View>
              <View className="flex-1 w-px bg-gray-100 my-1" />
            </View>
            <View className="flex-1 pb-3">
              <Text className="text-gray-900 font-medium text-sm">{item.title}</Text>
              {item.description && (
                <Text className="text-gray-500 text-sm mt-0.5">{item.description}</Text>
              )}
              <Text className="text-gray-300 text-xs mt-1">
                {item.actor ?? "System"} · {new Date(item.date).toLocaleDateString("en-US", {
                  month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
                })}
              </Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

// ─── Shared components ─────────────────────────────────────────────────────────

function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
      <View className="px-4 py-3 border-b border-gray-50">
        <Text className="text-gray-900 font-semibold text-sm">{title}</Text>
      </View>
      <View className="px-4 py-2">{children}</View>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between py-2">
      <Text className="text-gray-400 text-sm">{label}</Text>
      <Text className="text-gray-900 text-sm font-medium flex-1 text-right ml-4">{value}</Text>
    </View>
  );
}

function StatusPill({ status }: { status: string }) {
  const color = STATUS_COLORS[status] ?? COLORS.gray400;
  const label = STATUS_LABELS[status] ?? status;
  return (
    <View className="px-2 py-0.5 rounded-full" style={{ backgroundColor: color + "20" }}>
      <Text className="text-xs font-semibold" style={{ color }}>{label}</Text>
    </View>
  );
}

