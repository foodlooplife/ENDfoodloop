/**
 * useShopProducts — loads the product catalogue from /api/shop/products.
 * Falls back to demoProducts on error or when the API is unreachable.
 */

import { useEffect, useState } from "react";
import { useStableGetToken } from "@/hooks/useStableGetToken";
import type {
  EvidenceTier,
  PillarKey,
  Product,
  ProductCategory,
  ProductTierAccess,
} from "@/lib/types";
import { demoProducts } from "@/lib/demoData";
import { setCatalogCache } from "@/lib/shopServices";

const API_BASE = (process.env["EXPO_PUBLIC_API_BASE_URL"] ?? "").replace(/\/$/, "");

export type UseShopProductsResult =
  | { status: "loading" }
  | { status: "error"; products: Product[] }
  | { status: "ok"; products: Product[] };

const PILLAR_KEYS: PillarKey[] = ["fuel", "move", "recover", "mind"];
const CATEGORY_KEYS: ProductCategory[] = ["fuel", "move", "recover", "mind", "programs", "hardware"];
const TIER_KEYS: ProductTierAccess[] = ["free", "athlete", "longevity"];

function asPillarKey(v: unknown): PillarKey {
  return PILLAR_KEYS.includes(v as PillarKey) ? (v as PillarKey) : "fuel";
}

function asPillarKeys(v: unknown): PillarKey[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => asPillarKey(x));
}

function asCategory(v: unknown): ProductCategory {
  return CATEGORY_KEYS.includes(v as ProductCategory) ? (v as ProductCategory) : "fuel";
}

function asEvidenceTier(v: unknown): EvidenceTier {
  const n = Number(v);
  return ([1, 2, 3, 4] as EvidenceTier[]).includes(n as EvidenceTier)
    ? (n as EvidenceTier)
    : 3;
}

function asTierAccess(v: unknown): ProductTierAccess {
  return TIER_KEYS.includes(v as ProductTierAccess) ? (v as ProductTierAccess) : "free";
}

/** Map the raw server shape to the local Product type. */
function toProduct(raw: Record<string, unknown>): Product {
  const pillar = asPillarKey(raw["pillar"]);
  return {
    id: String(raw["id"] ?? ""),
    name: String(raw["name"] ?? ""),
    brand: String(raw["brand"] ?? ""),
    partner: typeof raw["partner"] === "string" ? raw["partner"] : undefined,
    partnerId: typeof raw["partnerId"] === "string" ? raw["partnerId"] : undefined,
    category: asCategory(raw["category"]),
    pillar,
    pillarTags: asPillarKeys(raw["pillarTags"]),
    triggerTags: Array.isArray(raw["triggerTags"]) ? (raw["triggerTags"] as string[]) : [],
    evidenceTier: asEvidenceTier(raw["evidenceTier"]),
    priceCents: Number(raw["priceCents"] ?? 0),
    blurb: typeof raw["blurb"] === "string" ? raw["blurb"] : "",
    reason: typeof raw["reason"] === "string" ? raw["reason"] : "",
    medicalClaimFree: true,
    requiresConsent: Boolean(raw["requiresConsent"]),
    freeAlternative: { title: "Kostenlose Alternative", detail: "Eigene Recherche" },
    usageInstructions: typeof raw["usageInstructions"] === "string" ? raw["usageInstructions"] : "",
    dosageLabel: typeof raw["dosageLabel"] === "string" ? raw["dosageLabel"] : undefined,
    observe: "",
    safetyNotes: typeof raw["safetyNotes"] === "string" ? raw["safetyNotes"] : undefined,
    active: Boolean(raw["active"]),
    placeholder: Boolean(raw["placeholder"]),
    tierAccess: asTierAccess(raw["tierAccess"]),
    refillAfterDays: typeof raw["refillAfterDays"] === "number" ? raw["refillAfterDays"] : undefined,
  };
}

export function useShopProducts(pillar?: string): UseShopProductsResult {
  const getToken = useStableGetToken();
  const [result, setResult] = useState<UseShopProductsResult>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const token = await getToken().catch(() => null);
        const url = pillar
          ? `${API_BASE}/api/shop/products?pillar=${encodeURIComponent(pillar)}`
          : `${API_BASE}/api/shop/products`;

        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const json = (await res.json()) as { products: Record<string, unknown>[] };
        const products = json.products.map(toProduct);
        if (!cancelled) {
          setCatalogCache(products);
          setResult({ status: "ok", products });
        }
      } catch {
        if (!cancelled) setResult({ status: "error", products: demoProducts });
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [pillar, getToken]);

  return result;
}
