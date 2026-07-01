import {
  ShoppingBag,
  Package,
  TrendingUp,
  RefreshCw,
  Tag,
  Plus,
  Edit,
  X,
  Check,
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
import {
  useListAdminShopProducts,
  useCreateAdminShopProduct,
  useUpdateAdminShopProduct,
} from "@workspace/api-client-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";

const PILLAR_OPTIONS = ["fuel", "move", "recover", "mind"];
const CATEGORY_OPTIONS = [
  "fuel",
  "move",
  "recover",
  "mind",
  "programs",
  "hardware",
];

type FormData = {
  name: string;
  brand: string;
  blurb: string;
  reason: string;
  category: string;
  pillar: string;
  pillarTags: string;
  triggerTags: string;
  imageUrl: string;
  evidenceTier: number;
  priceCents: number;
  isService: boolean;
  active: boolean;
  placeholder: boolean;
};

const EMPTY_FORM: FormData = {
  name: "",
  brand: "",
  blurb: "",
  reason: "",
  category: "fuel",
  pillar: "fuel",
  pillarTags: "",
  triggerTags: "",
  imageUrl: "",
  evidenceTier: 3,
  priceCents: 0,
  isService: false,
  active: true,
  placeholder: false,
};

function formatEur(cents: number) {
  return `€ ${(cents / 100).toFixed(2).replace(".", ",")}`;
}

const EVIDENCE_LABEL: Record<number, string> = {
  1: "★★★★ Stark",
  2: "★★★ Gut",
  3: "★★ Mäßig",
  4: "★ Gering",
};

export default function ShopAdminPage() {
  const { data, isLoading, refetch } = useListAdminShopProducts(
    {},
    { query: { queryKey: ["admin-shop-products"] } },
  );

  const createProduct = useCreateAdminShopProduct();
  const updateProduct = useUpdateAdminShopProduct();

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [pillarFilter, setPillarFilter] = useState<string>("all");

  const products = data?.products ?? [];
  const filtered =
    pillarFilter === "all"
      ? products
      : products.filter((p) => p.pillar === pillarFilter);

  const activeCount = products.filter((p) => p.active && !p.placeholder).length;
  const placeholderCount = products.filter((p) => p.placeholder).length;

  function openCreate() {
    setEditId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  }

  function parseTags(raw: string): string[] {
    return raw
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function openEdit(p: (typeof products)[number]) {
    setEditId(p.id);
    setForm({
      name: p.name,
      brand: p.brand,
      blurb: p.blurb ?? "",
      reason: p.reason ?? "",
      category: p.category,
      pillar: p.pillar,
      pillarTags: (p.pillarTags ?? []).join(", "),
      triggerTags: (p.triggerTags ?? []).join(", "),
      imageUrl: p.imageUrl ?? "",
      evidenceTier: p.evidenceTier,
      priceCents: p.priceCents,
      isService: p.isService,
      active: p.active,
      placeholder: p.placeholder,
    });
    setShowForm(true);
  }

  async function handleSave() {
    if (!form.name || !form.category || !form.pillar) return;
    setSaving(true);
    try {
      const body = {
        name: form.name,
        brand: form.brand,
        blurb: form.blurb || undefined,
        reason: form.reason || undefined,
        category: form.category,
        pillar: form.pillar,
        pillarTags: parseTags(form.pillarTags),
        triggerTags: parseTags(form.triggerTags),
        imageUrl: form.imageUrl || undefined,
        evidenceTier: form.evidenceTier,
        priceCents: form.priceCents,
        isService: form.isService,
        active: form.active,
        placeholder: form.placeholder,
      };
      if (editId) {
        await updateProduct.mutateAsync({ id: editId, data: body });
      } else {
        await createProduct.mutateAsync({ data: body });
      }
      await refetch();
      setShowForm(false);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(p: (typeof products)[number]) {
    await updateProduct.mutateAsync({
      id: p.id,
      data: {
        name: p.name,
        category: p.category,
        pillar: p.pillar,
        priceCents: p.priceCents,
        active: !p.active,
      },
    });
    await refetch();
  }

  return (
    <div className="p-8 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Shop-Produkte</h1>
          <p className="text-muted-foreground mt-1">Produktkatalog verwalten</p>
        </div>
        <Button onClick={openCreate} className="flex items-center gap-2">
          <Plus className="w-4 h-4" /> Neues Produkt
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Produkte gesamt", value: products.length, icon: Package },
          { label: "Aktiv", value: activeCount, icon: ShoppingBag },
          { label: "Platzhalter", value: placeholderCount, icon: Tag },
          {
            label: "Services",
            value: products.filter((p) => p.isService).length,
            icon: TrendingUp,
          },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {label}
              </CardTitle>
              <Icon className="w-4 h-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {isLoading ? "…" : value}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Pillar filter */}
      <div className="flex gap-2 flex-wrap">
        {["all", ...PILLAR_OPTIONS].map((p) => (
          <Button
            key={p}
            size="sm"
            variant={pillarFilter === p ? "default" : "outline"}
            onClick={() => setPillarFilter(p)}
          >
            {p === "all" ? "Alle" : p.charAt(0).toUpperCase() + p.slice(1)}
          </Button>
        ))}
      </div>

      {/* Product table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="w-5 h-5" /> Produkte ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center gap-2 py-8 text-muted-foreground">
              <RefreshCw className="w-4 h-4 animate-spin" /> Lade…
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Marke</TableHead>
                  <TableHead>Pillar</TableHead>
                  <TableHead>Kategorie</TableHead>
                  <TableHead>Evidenz</TableHead>
                  <TableHead>Preis</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium max-w-[200px] truncate">
                      {p.name}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {p.brand || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{p.pillar}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {p.category}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {EVIDENCE_LABEL[p.evidenceTier] ?? String(p.evidenceTier)}
                    </TableCell>
                    <TableCell className="font-mono">
                      {formatEur(p.priceCents)}
                    </TableCell>
                    <TableCell>
                      {p.placeholder ? (
                        <Badge variant="secondary">Kommt später</Badge>
                      ) : p.active ? (
                        <Badge className="bg-black text-white">Aktiv</Badge>
                      ) : (
                        <Badge variant="outline">Inaktiv</Badge>
                      )}
                      {p.isService && (
                        <Badge variant="outline" className="ml-1">
                          Service
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(p)}
                        >
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void toggleActive(p)}
                          title={p.active ? "Deaktivieren" : "Aktivieren"}
                        >
                          {p.active ? (
                            <X className="w-4 h-4" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="text-center text-muted-foreground py-8"
                    >
                      Keine Produkte
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Product form modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">
                  {editId ? "Produkt bearbeiten" : "Neues Produkt"}
                </h2>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowForm(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 space-y-1">
                  <Label>Name *</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Produktname"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Marke</Label>
                  <Input
                    value={form.brand}
                    onChange={(e) =>
                      setForm({ ...form, brand: e.target.value })
                    }
                    placeholder="Marke"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Preis (Cent)</Label>
                  <Input
                    type="number"
                    value={form.priceCents}
                    onChange={(e) =>
                      setForm({ ...form, priceCents: Number(e.target.value) })
                    }
                    min={0}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Pillar *</Label>
                  <Select
                    value={form.pillar}
                    onValueChange={(v) => setForm({ ...form, pillar: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PILLAR_OPTIONS.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Kategorie *</Label>
                  <Select
                    value={form.category}
                    onValueChange={(v) => setForm({ ...form, category: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORY_OPTIONS.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Evidenz-Tier</Label>
                  <Select
                    value={String(form.evidenceTier)}
                    onValueChange={(v) =>
                      setForm({ ...form, evidenceTier: Number(v) })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4].map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {EVIDENCE_LABEL[n]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-2 space-y-1">
                  <Label>Kurztext (Blurb)</Label>
                  <Input
                    value={form.blurb}
                    onChange={(e) =>
                      setForm({ ...form, blurb: e.target.value })
                    }
                    placeholder="z. B. 27 g Protein pro Portion"
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <Label>Begründung (Reason)</Label>
                  <Textarea
                    value={form.reason}
                    onChange={(e) =>
                      setForm({ ...form, reason: e.target.value })
                    }
                    rows={2}
                    placeholder="Warum empfehlen wir dieses Produkt?"
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <Label>Pillar-Tags</Label>
                  <Input
                    value={form.pillarTags}
                    onChange={(e) =>
                      setForm({ ...form, pillarTags: e.target.value })
                    }
                    placeholder="z. B. fuel, recover (kommagetrennt)"
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <Label>Trigger-Tags</Label>
                  <Input
                    value={form.triggerTags}
                    onChange={(e) =>
                      setForm({ ...form, triggerTags: e.target.value })
                    }
                    placeholder="z. B. low_sleep, high_stress (kommagetrennt)"
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <Label>Bild-URL</Label>
                  <Input
                    value={form.imageUrl}
                    onChange={(e) =>
                      setForm({ ...form, imageUrl: e.target.value })
                    }
                    placeholder="https://…"
                    type="url"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={form.active}
                    onCheckedChange={(v) =>
                      setForm({ ...form, active: Boolean(v) })
                    }
                    id="active"
                  />
                  <Label htmlFor="active">Aktiv</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={form.isService}
                    onCheckedChange={(v) =>
                      setForm({ ...form, isService: Boolean(v) })
                    }
                    id="isService"
                  />
                  <Label htmlFor="isService">Service</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={form.placeholder}
                    onCheckedChange={(v) =>
                      setForm({ ...form, placeholder: Boolean(v) })
                    }
                    id="placeholder"
                  />
                  <Label htmlFor="placeholder">Platzhalter</Label>
                </div>
              </div>

              <div className="flex gap-2 justify-end pt-2">
                <Button variant="outline" onClick={() => setShowForm(false)}>
                  Abbrechen
                </Button>
                <Button
                  onClick={() => void handleSave()}
                  disabled={saving || !form.name}
                >
                  {saving ? (
                    <RefreshCw className="w-4 h-4 animate-spin mr-2" />
                  ) : null}
                  {editId ? "Speichern" : "Erstellen"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
