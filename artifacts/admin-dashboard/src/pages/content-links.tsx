/**
 * Admin Content-Links Page
 *
 * Manages explicit article ↔ product cross-links.
 * - Lists all links with article title + product name
 * - Create: select article + product + relationType
 * - Delete individual links
 * - Backfill: auto-generate pillar-matched links for all published articles
 */

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@clerk/react";
import { Link2, Trash2, PlusCircle, RefreshCw, AlertTriangle, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

interface ContentLink {
  id: string;
  articleId: string;
  articleTitle: string;
  articleCategory: string;
  productId: string;
  productName: string;
  productBrand: string;
  productPillar: string;
  relationType: string;
  createdAt: string;
}

interface AdminArticle {
  id: string;
  title: string;
  category: string;
  status: string;
}

interface AdminProduct {
  id: string;
  name: string;
  brand: string;
  pillar: string;
}

const PILLAR_LABEL: Record<string, string> = {
  recover: "Recover",
  move: "Move",
  fuel: "Fuel",
  mind: "Mind",
};

export default function ContentLinksPage() {
  const { getToken } = useAuth();
  const [links, setLinks] = useState<ContentLink[]>([]);
  const [articles, setArticles] = useState<AdminArticle[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [newArticleId, setNewArticleId] = useState("");
  const [newProductId, setNewProductId] = useState("");
  const [newRelationType, setNewRelationType] = useState<"primary" | "supporting">("supporting");

  const fetchAll = useCallback(async () => {
    const token = await getToken();
    const headers = { Authorization: `Bearer ${token ?? ""}` };
    const [linksRes, articlesRes, productsRes] = await Promise.all([
      fetch(`${basePath}/api/admin/content-links`, { headers }),
      fetch(`${basePath}/api/admin/articles?limit=200`, { headers }),
      fetch(`${basePath}/api/admin/shop/products?limit=200`, { headers }),
    ]);
    if (linksRes.ok) setLinks(await linksRes.json());
    if (articlesRes.ok) {
      const data = await articlesRes.json();
      setArticles((data.articles ?? data ?? []).filter((a: AdminArticle) => a.status === "published"));
    }
    if (productsRes.ok) {
      const data = await productsRes.json();
      setProducts(data.products ?? data ?? []);
    }
    setLoading(false);
  }, [getToken]);

  useEffect(() => { void fetchAll(); }, [fetchAll]);

  const createLink = async () => {
    if (!newArticleId || !newProductId) return;
    setCreating(true);
    setMsg(null);
    try {
      const token = await getToken();
      const res = await fetch(`${basePath}/api/admin/content-links`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token ?? ""}` },
        body: JSON.stringify({ articleId: newArticleId, productId: newProductId, relationType: newRelationType }),
      });
      if (res.ok) {
        setMsg({ kind: "ok", text: "Link erstellt." });
        setNewArticleId("");
        setNewProductId("");
        await fetchAll();
      } else if (res.status === 409) {
        setMsg({ kind: "err", text: "Dieser Link existiert bereits." });
      } else {
        setMsg({ kind: "err", text: "Fehler beim Erstellen." });
      }
    } catch {
      setMsg({ kind: "err", text: "Netzwerkfehler." });
    }
    setCreating(false);
  };

  const deleteLink = async (id: string) => {
    const token = await getToken();
    const res = await fetch(`${basePath}/api/admin/content-links/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token ?? ""}` },
    });
    if (res.ok) await fetchAll();
  };

  const backfill = async () => {
    setBackfilling(true);
    setMsg(null);
    try {
      const token = await getToken();
      const res = await fetch(`${basePath}/api/admin/content-links/backfill`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token ?? ""}` },
      });
      if (res.ok) {
        const data: { created: number } = await res.json();
        setMsg({ kind: "ok", text: `Backfill abgeschlossen: ${data.created} neue Links erstellt.` });
        await fetchAll();
      } else {
        setMsg({ kind: "err", text: "Backfill fehlgeschlagen." });
      }
    } catch {
      setMsg({ kind: "err", text: "Netzwerkfehler." });
    }
    setBackfilling(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Link2 className="h-6 w-6" />
            Content-Links
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Verbindet Artikel mit Produkten für Cross-Promotion in der App.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={backfill}
          disabled={backfilling}
          className="gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${backfilling ? "animate-spin" : ""}`} />
          {backfilling ? "Läuft…" : "Pillar-Backfill"}
        </Button>
      </div>

      {msg && (
        <div className={`flex items-center gap-2 text-sm rounded-md px-3 py-2 ${
          msg.kind === "ok" ? "bg-green-50 text-green-800 border border-green-200" : "bg-red-50 text-red-800 border border-red-200"
        }`}>
          {msg.kind === "ok"
            ? <CheckCircle className="h-4 w-4 shrink-0" />
            : <AlertTriangle className="h-4 w-4 shrink-0" />}
          {msg.text}
        </div>
      )}

      {/* Create form */}
      <div className="rounded-lg border p-4 space-y-3">
        <h2 className="font-semibold text-sm">Neuen Link erstellen</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground font-medium">Artikel</label>
            <select
              className="w-full rounded-md border bg-background px-3 py-1.5 text-sm"
              value={newArticleId}
              onChange={(e) => setNewArticleId(e.target.value)}
            >
              <option value="">— Artikel wählen —</option>
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  [{a.category}] {a.title}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground font-medium">Produkt</label>
            <select
              className="w-full rounded-md border bg-background px-3 py-1.5 text-sm"
              value={newProductId}
              onChange={(e) => setNewProductId(e.target.value)}
            >
              <option value="">— Produkt wählen —</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{PILLAR_LABEL[p.pillar] ?? p.pillar}] {p.name} · {p.brand}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground font-medium">Typ</label>
            <select
              className="w-full rounded-md border bg-background px-3 py-1.5 text-sm"
              value={newRelationType}
              onChange={(e) => setNewRelationType(e.target.value as "primary" | "supporting")}
            >
              <option value="supporting">Supporting</option>
              <option value="primary">Primary</option>
            </select>
          </div>
        </div>
        <Button
          size="sm"
          onClick={createLink}
          disabled={creating || !newArticleId || !newProductId}
          className="gap-2"
        >
          <PlusCircle className="h-4 w-4" />
          {creating ? "Erstelle…" : "Link erstellen"}
        </Button>
      </div>

      {/* Links table */}
      <div className="rounded-lg border overflow-hidden">
        <div className="px-4 py-2.5 border-b bg-muted/30 flex items-center justify-between">
          <span className="text-sm font-medium">{links.length} Links</span>
        </div>
        {loading ? (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">Laden…</div>
        ) : links.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            Noch keine Links. Nutze den Backfill-Button für einen automatischen Start.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/20">
                <tr>
                  <th className="text-left px-4 py-2 text-xs text-muted-foreground font-medium">Artikel</th>
                  <th className="text-left px-4 py-2 text-xs text-muted-foreground font-medium">Produkt</th>
                  <th className="text-left px-4 py-2 text-xs text-muted-foreground font-medium">Typ</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {links.map((link, i) => (
                  <tr key={link.id} className={i % 2 === 0 ? "bg-background" : "bg-muted/10"}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium leading-tight" title={link.articleTitle}>
                        {link.articleTitle.length > 50 ? link.articleTitle.slice(0, 50) + "…" : link.articleTitle}
                      </div>
                      <div className="text-xs text-muted-foreground">{link.articleCategory}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{link.productName}</div>
                      <div className="text-xs text-muted-foreground">
                        {link.productBrand} · <Badge variant="outline" className="text-[10px] px-1 py-0">{PILLAR_LABEL[link.productPillar] ?? link.productPillar}</Badge>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={link.relationType === "primary" ? "default" : "secondary"} className="text-xs">
                        {link.relationType}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => deleteLink(link.id)}
                        title="Link löschen"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
