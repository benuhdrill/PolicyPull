import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  console.log("🌱 Seeding database...");

  // Create a demo agency
  const agency = await db.agency.upsert({
    where: { slug: "acme-insurance" },
    update: {},
    create: {
      name: "Acme Insurance Agency",
      slug: "acme-insurance",
      phone: "(555) 123-4567",
      address: "100 Main Street",
      city: "Austin",
      state: "TX",
      zip: "78701",
      npn: "1234567",
    },
  });

  console.log(`✅ Agency: ${agency.name} (${agency.id})`);

  // Create carriers
  const carriers = await Promise.all([
    db.carrier.upsert({
      where: { slug: "nationwide" },
      update: {},
      create: {
        name: "Nationwide Life Insurance",
        slug: "nationwide",
        phone: "1-800-882-2822",
        faxNumber: "1-800-237-6880",
        address: "One Nationwide Plaza",
        city: "Columbus",
        state: "OH",
        zip: "43215",
        website: "https://www.nationwide.com",
      },
    }),
    db.carrier.upsert({
      where: { slug: "transamerica" },
      update: {},
      create: {
        name: "Transamerica Life Insurance",
        slug: "transamerica",
        phone: "1-800-797-2643",
        faxNumber: "1-319-355-2015",
        city: "Cedar Rapids",
        state: "IA",
        zip: "52499",
        website: "https://www.transamerica.com",
      },
    }),
    db.carrier.upsert({
      where: { slug: "mutual-of-omaha" },
      update: {},
      create: {
        name: "Mutual of Omaha Insurance",
        slug: "mutual-of-omaha",
        phone: "1-800-775-6000",
        city: "Omaha",
        state: "NE",
        zip: "68175",
        website: "https://www.mutualofomaha.com",
      },
    }),
    db.carrier.upsert({
      where: { slug: "john-hancock" },
      update: {},
      create: {
        name: "John Hancock Life Insurance",
        slug: "john-hancock",
        phone: "1-800-333-0829",
        city: "Boston",
        state: "MA",
        zip: "02116",
        website: "https://www.johnhancock.com",
      },
    }),
    db.carrier.upsert({
      where: { slug: "prudential" },
      update: {},
      create: {
        name: "Prudential Insurance Company",
        slug: "prudential",
        phone: "1-800-778-2255",
        city: "Newark",
        state: "NJ",
        zip: "07102",
        website: "https://www.prudential.com",
      },
    }),
  ]);

  console.log(`✅ Created ${carriers.length} carriers`);

  // Create carrier form templates
  const surrenderFormTemplate = {
    fields: [
      { key: "clientName", label: "Insured Name" },
      { key: "dateOfBirth", label: "Date of Birth" },
      { key: "ssnLast4", label: "SSN (Last 4)" },
      { key: "address", label: "Mailing Address" },
      { key: "phone", label: "Phone Number" },
      { key: "email", label: "Email Address" },
      { key: "existingPolicyNumber", label: "Policy Number" },
      { key: "carrierName", label: "Insurance Company" },
      { key: "policyType", label: "Policy Type" },
      { key: "policyAmount", label: "Face Amount" },
      { key: "bankName", label: "Bank Name" },
      { key: "bankAccountType", label: "Account Type" },
      { key: "bankRouting", label: "ABA Routing Number" },
      { key: "bankAccount", label: "Account Number" },
      { key: "surrenderReason", label: "Reason for Surrender" },
      { key: "effectiveDate", label: "Requested Effective Date" },
    ],
  };

  for (const carrier of carriers) {
    await db.carrierForm.upsert({
      where: {
        id: `form-${carrier.slug}-surrender`,
      },
      update: {},
      create: {
        id: `form-${carrier.slug}-surrender`,
        carrierId: carrier.id,
        name: `${carrier.name} — Surrender/Cancellation Request`,
        description: "Standard life insurance surrender and cancellation request form",
        version: "2024.1",
        templateJson: JSON.stringify(surrenderFormTemplate),
        isActive: true,
      },
    });
  }

  console.log(`✅ Created form templates for all carriers`);
  console.log("\n🎉 Seed complete!");
  console.log(`\nAgency ID: ${agency.id}`);
  console.log("Copy this into your auth callback or user invite flow.\n");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
