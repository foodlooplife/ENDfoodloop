import {
  ShoppingBag,
  Package,
  TrendingUp,
  Star,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Tag,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const KPI_CARDS = [
  { label: "Bestellungen (30d)", value: "1 243", icon: ShoppingBag, delta: "+12 %" },
  { label: "Umsatz (30d)", value: "€ 42 180", icon: TrendingUp, delta: "+8 %" },
  { label: "Ø Warenkorb", value: "€ 33,94", icon: Tag, delta: "+3 %" },
  { label: "Nachbestellrate", value: "38 %", icon: RefreshCw, delta: "+5 pp" },
  { label: "Produkte aktiv", value: "34", icon: Package, delta: "" },
  { label: "Bundles aktiv", value: "5", icon: Star, delta: "" },
];

const TOP_PRODUCTS = [
  { name: "Omega-3 Ultra", brand: "NordOil", pillar: "Fuel", tier: 1, orders30d: 312, revCents: 1154000, rating: 4.8, safetyOk: true },
  { name: "Magnesium Bisglycinat", brand: "PureLab", pillar: "Recover", tier: 1, orders30d: 285, revCents: 712500, rating: 4.7, safetyOk: true },
  { name: "D3+K2 MK-7", brand: "NordOil", pillar: "Fuel", tier: 1, orders30d: 230, revCents: 804200, rating: 4.6, safetyOk: true },
  { name: "Kreatin Monohydrat", brand: "PureLab", pillar: "Move", tier: 1, orders30d: 198, revCents: 534600, rating: 4.9, safetyOk: true },
  { name: "Whey Protein", brand: "AlphaWhey", pillar: "Fuel", tier: 2, orders30d: 176, revCents: 616000, rating: 4.5, safetyOk: true },
  { name: "Ashwagandha KSM-66", brand: "AyurLab", pillar: "Mind", tier: 2, orders30d: 143, revCents: 358600, rating: 4.4, safetyOk: true },
  { name: "Peri-Workout Elektrolyte", brand: "HydraLab", pillar: "Move", tier: 2, orders30d: 134, revCents: 267200, rating: 4.6, safetyOk: true },
  { name: "Melatonin 0.5 mg", brand: "Circadia", pillar: "Recover", tier: 2, orders30d: 121, revCents: 205200, rating: 4.3, safetyOk: true },
];

const BUNDLES = [
  { name: "Runner Recovery Bundle", tier: "free", orders30d: 87, revCents: 869130, discount: "−20 %" },
  { name: "Sleep Support Bundle", tier: "free", orders30d: 79, revCents: 631210, discount: "−23 %" },
  { name: "Gym Performance Bundle", tier: "athlete", orders30d: 54, revCents: 647460, discount: "−19 %" },
  { name: "Mind Reset Bundle", tier: "free", orders30d: 48, revCents: 671520, discount: "−21 %" },
  { name: "Longevity Starter Bundle", tier: "longevity", orders30d: 31, revCents: 278690, discount: "" },
];

const SAFETY_FLAGS = [
  { product: "Melatonin 0.5 mg", reason: "Heilversprechen-Regex: 'verbessert Ihren Schlaf garantiert'", severity: "warning" as const, resolved: false },
  { product: "Ashwagandha KSM-66", reason: "Heilversprechen-Regex: 'heilt Stresserkrankungen'", severity: "error" as const, resolved: false },
  { product: "Omega-3 Ultra", reason: "Claim überprüft — konformer Wortlaut", severity: "warning" as const, resolved: true },
];

function fmt(cents: number) {
  return `€ ${(cents / 100).toLocaleString("de-DE", { minimumFractionDigits: 0 })}`;
}

const PILLAR_STYLE: Record<string, string> = {
  Fuel: "bg-foreground text-background",
  Recover: "bg-muted text-foreground",
  Move: "bg-muted text-foreground",
  Mind: "bg-muted text-foreground",
};

const TIER_LABEL: Record<string, string> = {
  free: "Free",
  athlete: "Athlete",
  longevity: "Longevity",
};

export default function ShopAdminPage() {
  return (
    <div className="p-6 space-y-8 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Shop</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Produkte, Bundles, Nachbestellraten und Legal-Safety-Flags (Demo-Daten).
        </p>
      </div>

      {/* KPI grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {KPI_CARDS.map(({ label, value, icon: Icon, delta }) => (
          <Card key={label}>
            <CardContent className="pt-4 pb-3 px-4">
              <div className="flex items-center gap-2 mb-2">
                <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                <span className="text-xs text-muted-foreground truncate">{label}</span>
              </div>
              <div className="text-xl font-bold tracking-tight">{value}</div>
              {delta ? (
                <div className="text-xs text-muted-foreground mt-0.5">{delta} ggü. Vormonat</div>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Top products table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Package className="h-4 w-4" />
            Top-Produkte (30 Tage)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produkt</TableHead>
                  <TableHead>Pillar</TableHead>
                  <TableHead>Evidence</TableHead>
                  <TableHead className="text-right">Bestellungen</TableHead>
                  <TableHead className="text-right">Umsatz</TableHead>
                  <TableHead className="text-right">Rating</TableHead>
                  <TableHead>Safety</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {TOP_PRODUCTS.map((p) => (
                  <TableRow key={p.name}>
                    <TableCell>
                      <div className="font-medium text-sm">{p.name}</div>
                      <div className="text-xs text-muted-foreground">{p.brand}</div>
                    </TableCell>
                    <TableCell>
                      <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${PILLAR_STYLE[p.pillar] ?? "bg-muted text-foreground"}`}>
                        {p.pillar}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        Tier {p.tier}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-sm">{p.orders30d}</TableCell>
                    <TableCell className="text-right tabular-nums text-sm">{fmt(p.revCents)}</TableCell>
                    <TableCell className="text-right tabular-nums text-sm">
                      <span className="flex items-center justify-end gap-1">
                        <Star className="h-3 w-3 fill-foreground text-foreground" />
                        {p.rating}
                      </span>
                    </TableCell>
                    <TableCell>
                      {p.safetyOk ? (
                        <CheckCircle className="h-4 w-4 text-foreground" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Bundles table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Star className="h-4 w-4" />
            Bundles
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Bundle</TableHead>
                  <TableHead>Tier</TableHead>
                  <TableHead>Rabatt</TableHead>
                  <TableHead className="text-right">Bestellungen (30d)</TableHead>
                  <TableHead className="text-right">Umsatz (30d)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {BUNDLES.map((b) => (
                  <TableRow key={b.name}>
                    <TableCell className="font-medium text-sm">{b.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs capitalize">
                        {TIER_LABEL[b.tier] ?? b.tier}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{b.discount || "—"}</TableCell>
                    <TableCell className="text-right tabular-nums text-sm">{b.orders30d}</TableCell>
                    <TableCell className="text-right tabular-nums text-sm">{fmt(b.revCents)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Safety flags */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            Legal Safety Flags
            <Badge variant="outline" className="ml-auto text-xs">
              {SAFETY_FLAGS.filter((f) => !f.resolved).length} offen
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {SAFETY_FLAGS.map((f) => (
            <div
              key={f.product + f.reason}
              className={`flex items-start gap-3 rounded-lg border p-3 ${
                f.resolved ? "opacity-50" : ""
              }`}
            >
              {f.resolved ? (
                <CheckCircle className="h-4 w-4 text-foreground mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle className={`h-4 w-4 mt-0.5 shrink-0 ${f.severity === "error" ? "text-foreground" : "text-muted-foreground"}`} />
              )}
              <div className="min-w-0">
                <div className="text-sm font-medium">{f.product}</div>
                <div className="text-xs text-muted-foreground mt-0.5 break-words">{f.reason}</div>
              </div>
              {f.resolved ? (
                <Badge variant="outline" className="ml-auto text-xs shrink-0">Gelöst</Badge>
              ) : (
                <Badge variant="outline" className={`ml-auto text-xs shrink-0 ${f.severity === "error" ? "border-foreground" : ""}`}>
                  {f.severity === "error" ? "Kritisch" : "Warnung"}
                </Badge>
              )}
            </div>
          ))}
          <p className="text-xs text-muted-foreground pt-1">
            Heilversprechen-Scan läuft automatisch bei jeder Produktanlage und -änderung.
          </p>
        </CardContent>
      </Card>

      {/* Refill reminder stats */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <RefreshCw className="h-4 w-4" />
            Nachbestellerinnerungen (Demo)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-lg border p-4 text-center">
              <div className="text-2xl font-bold">847</div>
              <div className="text-xs text-muted-foreground mt-1">Aktive Erinnerungen</div>
            </div>
            <div className="rounded-lg border p-4 text-center">
              <div className="text-2xl font-bold">62 %</div>
              <div className="text-xs text-muted-foreground mt-1">Conversion-Rate</div>
            </div>
            <div className="rounded-lg border p-4 text-center">
              <div className="text-2xl font-bold">24 d</div>
              <div className="text-xs text-muted-foreground mt-1">Ø Tage bis Nachbestellung</div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Erinnerungen werden aus Kaufdaten + Produktlaufzeit abgeleitet — keine separaten Push-Nachrichten ohne Consent I.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
