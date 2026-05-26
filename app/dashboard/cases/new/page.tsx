"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ChevronRight, User, Shield, Building2, AlertCircle, Loader2 } from "lucide-react";

const US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"];

const newCaseSchema = z.object({
  // Client info
  firstName: z.string().min(1, "Required"),
  lastName: z.string().min(1, "Required"),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  phone: z.string().optional(),
  dateOfBirth: z.string().min(1, "Required"),
  ssnLast4: z.string().length(4, "Must be exactly 4 digits").regex(/^\d{4}$/, "Digits only").optional().or(z.literal("")),
  addressLine1: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zip: z.string().optional(),

  // Policy info
  existingPolicyNumber: z.string().optional(),
  existingPolicyType: z.string().optional(),
  existingPolicyAmount: z.string().optional(),
  carrierId: z.string().optional(),
  newPolicyNumber: z.string().optional(),
  newCarrierName: z.string().optional(),
});

type FormData = z.infer<typeof newCaseSchema>;

export default function NewCasePage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormData>({
    resolver: zodResolver(newCaseSchema),
    defaultValues: {},
  });

  const { register, handleSubmit, formState: { errors }, watch, setValue } = form;

  async function onSubmit(data: FormData) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newClient: {
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email || undefined,
            phone: data.phone || undefined,
            dateOfBirth: data.dateOfBirth,
            ssnLast4: data.ssnLast4 || undefined,
            addressLine1: data.addressLine1 || undefined,
            city: data.city || undefined,
            state: data.state || undefined,
            zip: data.zip || undefined,
          },
          carrierId: data.carrierId || undefined,
          existingPolicyNumber: data.existingPolicyNumber || undefined,
          existingPolicyType: data.existingPolicyType || undefined,
          existingPolicyAmount: data.existingPolicyAmount || undefined,
          newPolicyNumber: data.newPolicyNumber || undefined,
          newCarrierName: data.newCarrierName || undefined,
        }),
      });

      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error ?? "Failed to create case");
      }

      const { id } = await res.json();
      router.push(`/dashboard/cases/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  const steps = [
    { n: 1, label: "Client Info", icon: User },
    { n: 2, label: "Policy Details", icon: Shield },
    { n: 3, label: "Replacement Info", icon: Building2 },
  ];

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header title="New Replacement Case" subtitle="Start a new policy replacement workflow" />

      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto">
          {/* Step indicator */}
          <div className="flex items-center gap-2 mb-8">
            {steps.map((s, i) => {
              const Icon = s.icon;
              const isActive = step === s.n;
              const isDone = step > s.n;
              return (
                <div key={s.n} className="flex items-center gap-2 flex-1">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold transition-colors ${
                    isDone ? "bg-emerald-500 text-white" :
                    isActive ? "bg-blue-600 text-white" :
                    "bg-gray-100 text-gray-400"
                  }`}>
                    {isDone ? "✓" : <Icon className="h-4 w-4" />}
                  </div>
                  <span className={`text-sm font-medium ${isActive ? "text-gray-900" : "text-gray-400"}`}>
                    {s.label}
                  </span>
                  {i < steps.length - 1 && (
                    <ChevronRight className="h-4 w-4 text-gray-300 flex-1 max-w-8" />
                  )}
                </div>
              );
            })}
          </div>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)}>
            {/* Step 1: Client Information */}
            {step === 1 && (
              <Card>
                <CardHeader>
                  <CardTitle>Client Information</CardTitle>
                  <CardDescription>
                    Enter the policyholder's personal information. SSN and date of birth are encrypted at rest.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="firstName">First Name *</Label>
                      <Input id="firstName" {...register("firstName")} placeholder="Jane" />
                      {errors.firstName && <p className="text-xs text-red-500">{errors.firstName.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="lastName">Last Name *</Label>
                      <Input id="lastName" {...register("lastName")} placeholder="Smith" />
                      {errors.lastName && <p className="text-xs text-red-500">{errors.lastName.message}</p>}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="dateOfBirth">Date of Birth *</Label>
                      <Input id="dateOfBirth" type="date" {...register("dateOfBirth")} />
                      {errors.dateOfBirth && <p className="text-xs text-red-500">{errors.dateOfBirth.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ssnLast4">SSN Last 4 Digits</Label>
                      <Input id="ssnLast4" {...register("ssnLast4")} placeholder="1234" maxLength={4} className="font-mono" />
                      {errors.ssnLast4 && <p className="text-xs text-red-500">{errors.ssnLast4.message}</p>}
                    </div>
                  </div>

                  <Separator />

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="email">Email</Label>
                      <Input id="email" type="email" {...register("email")} placeholder="jane@example.com" />
                      {errors.email && <p className="text-xs text-red-500">{errors.email.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="phone">Phone</Label>
                      <Input id="phone" {...register("phone")} placeholder="(555) 000-0000" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="addressLine1">Street Address</Label>
                    <Input id="addressLine1" {...register("addressLine1")} placeholder="123 Main St" />
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="col-span-1 space-y-1.5">
                      <Label htmlFor="city">City</Label>
                      <Input id="city" {...register("city")} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>State</Label>
                      <Select onValueChange={(v) => setValue("state", v)}>
                        <SelectTrigger>
                          <SelectValue placeholder="State" />
                        </SelectTrigger>
                        <SelectContent>
                          {US_STATES.map((s) => (
                            <SelectItem key={s} value={s}>{s}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="zip">ZIP</Label>
                      <Input id="zip" {...register("zip")} placeholder="12345" />
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button type="button" onClick={() => setStep(2)}>
                      Next: Policy Details <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Step 2: Existing Policy */}
            {step === 2 && (
              <Card>
                <CardHeader>
                  <CardTitle>Existing Policy Details</CardTitle>
                  <CardDescription>Information about the policy being replaced (outgoing carrier).</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="existingPolicyNumber">Policy Number</Label>
                      <Input id="existingPolicyNumber" {...register("existingPolicyNumber")} placeholder="e.g. 1234567890" className="font-mono" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Policy Type</Label>
                      <Select onValueChange={(v) => setValue("existingPolicyType", v)}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          {["Whole Life","Term Life","Universal Life","Variable Life","Indexed Universal Life","Final Expense","Annuity"].map((t) => (
                            <SelectItem key={t} value={t}>{t}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="existingPolicyAmount">Face Amount / Death Benefit</Label>
                    <Input id="existingPolicyAmount" {...register("existingPolicyAmount")} placeholder="$100,000" />
                  </div>

                  <div className="flex justify-between pt-2">
                    <Button type="button" variant="outline" onClick={() => setStep(1)}>Back</Button>
                    <Button type="button" onClick={() => setStep(3)}>
                      Next: Replacement Info <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Step 3: Replacement / New Policy */}
            {step === 3 && (
              <Card>
                <CardHeader>
                  <CardTitle>Replacement Policy</CardTitle>
                  <CardDescription>Details about the new policy being issued.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="newPolicyNumber">New Policy Number</Label>
                    <Input id="newPolicyNumber" {...register("newPolicyNumber")} placeholder="e.g. NP-9876543210" className="font-mono" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="newCarrierName">New Carrier Name</Label>
                    <Input id="newCarrierName" {...register("newCarrierName")} placeholder="e.g. Nationwide Life" />
                  </div>

                  <div className="rounded-lg bg-amber-50 border border-amber-100 p-4 mt-2">
                    <p className="text-sm font-medium text-amber-800">Compliance notice</p>
                    <p className="text-xs text-amber-700 mt-1 leading-relaxed">
                      No forms will be automatically submitted. You must explicitly review and approve all surrender
                      documents before they are sent to the carrier. This action is logged for compliance purposes.
                    </p>
                  </div>

                  <div className="flex justify-between pt-2">
                    <Button type="button" variant="outline" onClick={() => setStep(2)}>Back</Button>
                    <Button type="submit" disabled={submitting} variant="success">
                      {submitting ? (
                        <><Loader2 className="h-4 w-4 animate-spin" /> Creating case...</>
                      ) : (
                        "Create Case"
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}
