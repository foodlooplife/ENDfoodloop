import { getUncachableStripeClient } from "./stripeClient";

/**
 * Seeds the FoodLoop subscription tiers in Stripe: Athlete and Longevity.
 * (Free is the implicit default tier and is NOT a Stripe product.)
 *
 * Each paid tier gets a product carrying `metadata.tier` (the entitlement key
 * the server reads) plus a monthly and a yearly recurring price in EUR.
 *
 * Idempotent: re-running skips tiers whose product already exists.
 *
 * Run with: pnpm --filter @workspace/scripts exec tsx src/seed-products.ts
 */
interface TierSeed {
  tier: "athlete" | "longevity";
  name: string;
  description: string;
  monthly: number; // cents
  yearly: number; // cents
}

const TIERS: TierSeed[] = [
  {
    tier: "athlete",
    name: "FoodLoop Athlete",
    description:
      "Für ambitionierte Sportler: erweiterte Trainings- & Recovery-Analysen, voller AI-Coach, alle Pillar-Features.",
    monthly: 999,
    yearly: 9900,
  },
  {
    tier: "longevity",
    name: "FoodLoop Longevity",
    description:
      "Das komplette Longevity-Programm: alles aus Athlete plus Langzeit-Biomarker, Protokoll-Wirkungsanalysen und Prioritäts-Support.",
    monthly: 1999,
    yearly: 19900,
  },
];

async function createProducts() {
  const stripe = await getUncachableStripeClient();
  console.log("Seeding FoodLoop subscription tiers in Stripe...");

  for (const t of TIERS) {
    const existing = await stripe.products.search({
      query: `metadata['tier']:'${t.tier}' AND active:'true'`,
    });

    if (existing.data.length > 0) {
      console.log(
        `Tier "${t.tier}" already exists (${existing.data[0].id}). Skipping.`,
      );
      continue;
    }

    const product = await stripe.products.create({
      name: t.name,
      description: t.description,
      metadata: { tier: t.tier },
    });
    console.log(`Created product: ${product.name} (${product.id})`);

    const monthly = await stripe.prices.create({
      product: product.id,
      unit_amount: t.monthly,
      currency: "eur",
      recurring: { interval: "month" },
      metadata: { tier: t.tier, period: "month" },
    });
    console.log(`  monthly ${(t.monthly / 100).toFixed(2)} € (${monthly.id})`);

    const yearly = await stripe.prices.create({
      product: product.id,
      unit_amount: t.yearly,
      currency: "eur",
      recurring: { interval: "year" },
      metadata: { tier: t.tier, period: "year" },
    });
    console.log(`  yearly ${(t.yearly / 100).toFixed(2)} € (${yearly.id})`);
  }

  console.log("✓ Done. Webhooks will sync products & prices to the database.");
}

createProducts().catch((err: unknown) => {
  console.error(
    "Error seeding products:",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});
