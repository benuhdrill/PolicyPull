import { useState, useEffect } from "react";
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { createCase, getCarriers, Carrier } from "@/lib/api";
import { COLORS } from "@/constants/config";

const STEPS = ["Client", "Policy", "Review"] as const;
type Step = typeof STEPS[number];

interface ClientForm {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  ssnLast4: string;
  email: string;
  phone: string;
}

interface PolicyForm {
  carrierId: string;
  existingPolicyNumber: string;
  existingPolicyType: string;
  existingPolicyAmount: string;
}

const POLICY_TYPES = ["Whole Life", "Term Life", "Universal Life", "Variable Life", "Annuity"];

export default function NewCaseScreen() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("Client");
  const [submitting, setSubmitting] = useState(false);
  const [carriers, setCarriers] = useState<Carrier[]>([]);

  const [client, setClient] = useState<ClientForm>({
    firstName: "", lastName: "", dateOfBirth: "", ssnLast4: "",
    email: "", phone: "",
  });

  const [policy, setPolicy] = useState<PolicyForm>({
    carrierId: "", existingPolicyNumber: "", existingPolicyType: "", existingPolicyAmount: "",
  });

  useEffect(() => {
    getCarriers().then(setCarriers).catch(() => {});
  }, []);

  function validateClient(): string | null {
    if (!client.firstName.trim()) return "First name is required";
    if (!client.lastName.trim()) return "Last name is required";
    if (!client.dateOfBirth.trim()) return "Date of birth is required";
    return null;
  }

  function handleNext() {
    if (step === "Client") {
      const err = validateClient();
      if (err) { Alert.alert("Validation", err); return; }
      setStep("Policy");
    } else if (step === "Policy") {
      setStep("Review");
    }
  }

  function handleBack() {
    if (step === "Policy") setStep("Client");
    else if (step === "Review") setStep("Policy");
  }

  async function handleSubmit() {
    setSubmitting(true);
    try {
      const result = await createCase({
        client: {
          firstName: client.firstName.trim(),
          lastName: client.lastName.trim(),
          dateOfBirth: client.dateOfBirth.trim(),
          ssnLast4: client.ssnLast4.trim() || undefined,
          email: client.email.trim() || undefined,
          phone: client.phone.trim() || undefined,
        },
        carrierId: policy.carrierId || undefined,
        existingPolicyNumber: policy.existingPolicyNumber.trim() || undefined,
        existingPolicyType: policy.existingPolicyType || undefined,
        existingPolicyAmount: policy.existingPolicyAmount.trim() || undefined,
      });
      router.replace(`/case/${result.id}`);
    } catch (e) {
      Alert.alert("Error", "Failed to create case. Check your connection.");
    } finally {
      setSubmitting(false);
    }
  }

  const selectedCarrier = carriers.find(c => c.id === policy.carrierId);
  const stepIndex = STEPS.indexOf(step);

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-white"
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* Progress */}
      <View className="px-5 pt-3 pb-4 border-b border-gray-100">
        <View className="flex-row gap-2">
          {STEPS.map((s, i) => (
            <View
              key={s}
              className="flex-1 h-1.5 rounded-full"
              style={{ backgroundColor: i <= stepIndex ? COLORS.brand : "#e5e7eb" }}
            />
          ))}
        </View>
        <View className="flex-row justify-between mt-2">
          {STEPS.map((s, i) => (
            <Text
              key={s}
              className="text-xs font-medium"
              style={{ color: i <= stepIndex ? COLORS.brand : "#9ca3af" }}
            >
              {s}
            </Text>
          ))}
        </View>
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
        {step === "Client" && (
          <ClientStep client={client} onChange={f => setClient(f)} />
        )}
        {step === "Policy" && (
          <PolicyStep
            policy={policy}
            onChange={setPolicy}
            carriers={carriers}
          />
        )}
        {step === "Review" && (
          <ReviewStep
            client={client}
            policy={policy}
            carrierName={selectedCarrier?.name}
          />
        )}
      </ScrollView>

      {/* Footer */}
      <View className="px-5 py-4 border-t border-gray-100 flex-row gap-3">
        {step !== "Client" && (
          <TouchableOpacity
            onPress={handleBack}
            className="flex-1 py-4 rounded-2xl items-center border border-gray-200"
          >
            <Text className="text-gray-600 font-semibold">Back</Text>
          </TouchableOpacity>
        )}

        {step !== "Review" ? (
          <TouchableOpacity
            onPress={handleNext}
            className="flex-1 py-4 rounded-2xl items-center"
            style={{ backgroundColor: COLORS.brand }}
          >
            <Text className="text-white font-semibold">Next</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={handleSubmit}
            disabled={submitting}
            className="flex-1 py-4 rounded-2xl items-center flex-row justify-center gap-2"
            style={{ backgroundColor: submitting ? "#93c5fd" : COLORS.brand }}
          >
            {submitting && <ActivityIndicator color="white" size="small" />}
            <Text className="text-white font-semibold">Create Case</Text>
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function Field({
  label, value, onChange, placeholder, keyboardType, maxLength, required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "email-address" | "phone-pad" | "numeric";
  maxLength?: number;
  required?: boolean;
}) {
  return (
    <View className="mb-4">
      <Text className="text-gray-700 text-sm font-medium mb-1.5">
        {label}{required && <Text className="text-red-400"> *</Text>}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#9ca3af"
        keyboardType={keyboardType ?? "default"}
        maxLength={maxLength}
        className="border border-gray-200 rounded-xl px-4 py-3 text-gray-900 text-base bg-gray-50"
      />
    </View>
  );
}

function ClientStep({ client, onChange }: { client: ClientForm; onChange: (f: ClientForm) => void }) {
  const set = (k: keyof ClientForm) => (v: string) => onChange({ ...client, [k]: v });

  return (
    <View>
      <Text className="text-gray-900 text-lg font-bold mb-4">Client Information</Text>
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Field label="First Name" value={client.firstName} onChange={set("firstName")} required placeholder="Jane" />
        </View>
        <View className="flex-1">
          <Field label="Last Name" value={client.lastName} onChange={set("lastName")} required placeholder="Smith" />
        </View>
      </View>
      <Field
        label="Date of Birth"
        value={client.dateOfBirth}
        onChange={set("dateOfBirth")}
        placeholder="MM/DD/YYYY"
        required
      />
      <Field
        label="SSN Last 4"
        value={client.ssnLast4}
        onChange={set("ssnLast4")}
        placeholder="1234"
        keyboardType="numeric"
        maxLength={4}
      />
      <Field label="Email" value={client.email} onChange={set("email")} placeholder="jane@example.com" keyboardType="email-address" />
      <Field label="Phone" value={client.phone} onChange={set("phone")} placeholder="(555) 555-5555" keyboardType="phone-pad" />
    </View>
  );
}

function PolicyStep({
  policy, onChange, carriers,
}: {
  policy: PolicyForm;
  onChange: (f: PolicyForm) => void;
  carriers: Carrier[];
}) {
  const set = (k: keyof PolicyForm) => (v: string) => onChange({ ...policy, [k]: v });

  return (
    <View>
      <Text className="text-gray-900 text-lg font-bold mb-4">Policy Details</Text>

      <Text className="text-gray-700 text-sm font-medium mb-2">Carrier</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4 -mx-1">
        {carriers.map(c => (
          <TouchableOpacity
            key={c.id}
            onPress={() => onChange({ ...policy, carrierId: c.id })}
            className="mx-1 px-4 py-2 rounded-xl border"
            style={{
              borderColor: policy.carrierId === c.id ? COLORS.brand : "#e5e7eb",
              backgroundColor: policy.carrierId === c.id ? COLORS.brand + "10" : "#fff",
            }}
          >
            <Text
              className="text-sm font-medium"
              style={{ color: policy.carrierId === c.id ? COLORS.brand : "#374151" }}
            >
              {c.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Field
        label="Existing Policy Number"
        value={policy.existingPolicyNumber}
        onChange={set("existingPolicyNumber")}
        placeholder="Policy #"
      />

      <Text className="text-gray-700 text-sm font-medium mb-2">Policy Type</Text>
      <View className="flex-row flex-wrap gap-2 mb-4">
        {POLICY_TYPES.map(t => (
          <TouchableOpacity
            key={t}
            onPress={() => onChange({ ...policy, existingPolicyType: t })}
            className="px-3 py-1.5 rounded-xl border"
            style={{
              borderColor: policy.existingPolicyType === t ? COLORS.brand : "#e5e7eb",
              backgroundColor: policy.existingPolicyType === t ? COLORS.brand + "10" : "#fff",
            }}
          >
            <Text
              className="text-sm"
              style={{ color: policy.existingPolicyType === t ? COLORS.brand : "#374151" }}
            >
              {t}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Field
        label="Policy Amount"
        value={policy.existingPolicyAmount}
        onChange={set("existingPolicyAmount")}
        placeholder="e.g. 250000"
        keyboardType="numeric"
      />
    </View>
  );
}

function ReviewStep({
  client, policy, carrierName,
}: {
  client: ClientForm;
  policy: PolicyForm;
  carrierName?: string;
}) {
  return (
    <View>
      <Text className="text-gray-900 text-lg font-bold mb-4">Review & Confirm</Text>

      <ReviewSection title="Client">
        <ReviewRow label="Name" value={`${client.firstName} ${client.lastName}`} />
        <ReviewRow label="DOB" value={client.dateOfBirth || "—"} />
        {client.ssnLast4 && <ReviewRow label="SSN Last 4" value={`···· ${client.ssnLast4}`} />}
        {client.email && <ReviewRow label="Email" value={client.email} />}
        {client.phone && <ReviewRow label="Phone" value={client.phone} />}
      </ReviewSection>

      <ReviewSection title="Policy">
        <ReviewRow label="Carrier" value={carrierName ?? "—"} />
        <ReviewRow label="Policy #" value={policy.existingPolicyNumber || "—"} />
        <ReviewRow label="Type" value={policy.existingPolicyType || "—"} />
        {policy.existingPolicyAmount && (
          <ReviewRow label="Amount" value={`$${policy.existingPolicyAmount}`} />
        )}
      </ReviewSection>

      <Text className="text-gray-400 text-xs text-center mt-4">
        A case will be created with status INTAKE.{"\n"}
        You can upload documents and fill forms from the case detail.
      </Text>
    </View>
  );
}

function ReviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="bg-gray-50 rounded-2xl p-4 mb-4">
      <Text className="text-gray-500 text-xs font-semibold uppercase tracking-wide mb-3">{title}</Text>
      {children}
    </View>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between py-1">
      <Text className="text-gray-500 text-sm">{label}</Text>
      <Text className="text-gray-900 text-sm font-medium">{value}</Text>
    </View>
  );
}
