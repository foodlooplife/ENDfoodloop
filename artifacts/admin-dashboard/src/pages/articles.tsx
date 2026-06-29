/**
 * Admin Articles Page
 *
 * Displays:
 * - Today's article preview (title, status, safety)
 * - Archive table with read/quiz/save stats
 * - Category interest breakdown
 * - Actions: Reject (→ re-generate), Inline-Edit (title/content), Topic settings
 */

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@clerk/react";
import {
  BookOpen,
  RefreshCw,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Edit2,
  Save,
  X,
  Zap,
  BarChart2,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

const TOPIC_CLUSTERS = [
  { id: "sleep_quality", label: "Schlafqualität" },
  { id: "hrv_nervous_system", label: "HRV & Nervensystem" },
  { id: "cortisol_stress", label: "Cortisol & Stress" },
  { id: "sleep_muscle", label: "Schlaf & Muskeln" },
  { id: "zone2_cardio", label: "Zone-2-Cardio" },
  { id: "strength_recovery", label: "Kraft & Erholung" },
  { id: "protein_timing", label: "Protein-Timing" },
  { id: "chrono_nutrition", label: "Chrono-Ernährung" },
  { id: "gut_health", label: "Darmgesundheit" },
  { id: "focus_dopamine", label: "Fokus & Dopamin" },
  { id: "breathwork_meditation", label: "Atemarbeit" },
  { id: "cold_heat_exposure", label: "Kälte & Wärme" },
  { id: "mobility_fascia", label: "Mobilität & Faszien" },
];

interface ArticleStats {
  reads: number;
  completed: number;
  quizAnswered: number;
  saved: number;
}

interface AdminArticle {
  id: string;
  date: string;
  title: string;
  subtitle?: string;
  category: string;
  status: string;
  safetyPassed: boolean;
  safetyViolations?: string[];
  readingTimeMin: number;
  createdByAi: boolean;
  publishedAt?: string;
  stats: ArticleStats;
}

interface ArticleSettings {
  prioritizedTopics: string[];
  excludedTopics: string[];
}

export default function ArticlesPage() {
  const { getToken } = useAuth();
  const [articles, setArticles] = useState<AdminArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [settings, setSettings] = useState<ArticleSettings>({ prioritizedTopics: [], excludedTopics: [] });
  const [showSettings, setShowSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadArticles = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${basePath}/api/admin/articles`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as { articles: AdminArticle[] };
      setArticles(data.articles);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  const loadSettings = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${basePath}/api/admin/article-settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json() as ArticleSettings;
        setSettings(data);
      }
    } catch {}
  }, [getToken]);

  useEffect(() => {
    void Promise.all([loadArticles(), loadSettings()]);
  }, [loadArticles, loadSettings]);

  const today = articles.find((a) => {
    const todayStr = new Date().toISOString().split("T")[0];
    return a.date === todayStr;
  });

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    try {
      const token = await getToken();
      const res = await fetch(`${basePath}/api/admin/generate-article`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ date: new Date().toISOString().split("T")[0] }),
      });
      const data = await res.json() as { message: string };
      if (!res.ok) throw new Error(data.message ?? `HTTP ${res.status}`);
      await loadArticles();
    } catch (e) {
      setError(String(e));
    } finally {
      setGenerating(false);
    }
  }

  async function handleReject(id: string) {
    try {
      const token = await getToken();
      await fetch(`${basePath}/api/admin/articles/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: "rejected" }),
      });
      await loadArticles();
    } catch (e) {
      setError(String(e));
    }
  }

  async function handlePublish(id: string) {
    try {
      const token = await getToken();
      await fetch(`${basePath}/api/admin/articles/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: "published" }),
      });
      await loadArticles();
    } catch (e) {
      setError(String(e));
    }
  }

  function startEdit(a: AdminArticle) {
    setEditingId(a.id);
    setEditTitle(a.title);
    setEditBody("");
  }

  async function saveEdit(id: string) {
    setSavingEdit(true);
    try {
      const token = await getToken();
      const body: Record<string, string> = {};
      if (editTitle) body.title = editTitle;
      if (editBody) body.body = editBody;
      await fetch(`${basePath}/api/admin/articles/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      setEditingId(null);
      await loadArticles();
    } catch (e) {
      setError(String(e));
    } finally {
      setSavingEdit(false);
    }
  }

  async function saveSettings() {
    setSavingSettings(true);
    try {
      const token = await getToken();
      await fetch(`${basePath}/api/admin/article-settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(settings),
      });
    } catch (e) {
      setError(String(e));
    } finally {
      setSavingSettings(false);
    }
  }

  function toggleTopic(id: string, list: "prioritizedTopics" | "excludedTopics") {
    setSettings((prev) => {
      const current = prev[list];
      const other = list === "prioritizedTopics" ? "excludedTopics" : "prioritizedTopics";
      if (current.includes(id)) {
        return { ...prev, [list]: current.filter((t) => t !== id) };
      }
      return {
        ...prev,
        [list]: [...current, id],
        [other]: prev[other].filter((t) => t !== id),
      };
    });
  }

  const readRate = (a: AdminArticle) =>
    a.stats.reads > 0 ? Math.round((a.stats.completed / a.stats.reads) * 100) : 0;
  const quizRate = (a: AdminArticle) =>
    a.stats.reads > 0 ? Math.round((a.stats.quizAnswered / a.stats.reads) * 100) : 0;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            Artikel-Verwaltung
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Tagesartikel · Archiv · Themen-Priorisierung
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowSettings(!showSettings)}
            className="gap-2"
          >
            <Settings className="h-4 w-4" />
            Themen
          </Button>
          <Button onClick={handleGenerate} disabled={generating} size="sm" className="gap-2">
            <RefreshCw className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} />
            {generating ? "Generiere…" : "Heute generieren"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {/* Today's article preview */}
      {today && (
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Heute
            </h2>
            <div className="flex items-center gap-2">
              {today.safetyPassed ? (
                <Badge variant="outline" className="gap-1 text-green-700 border-green-200 bg-green-50">
                  <CheckCircle className="h-3 w-3" />
                  Safety OK
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1 text-destructive border-destructive/30 bg-destructive/5">
                  <XCircle className="h-3 w-3" />
                  Safety fehlgeschlagen
                </Badge>
              )}
              <Badge variant={today.status === "published" ? "default" : "secondary"}>
                {today.status}
              </Badge>
            </div>
          </div>

          {editingId === today.id ? (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Titel</label>
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Haupttext (optional)</label>
                <Textarea
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  rows={6}
                  className="mt-1 font-mono text-xs"
                  placeholder="Leer lassen um unverändert zu behalten…"
                />
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => saveEdit(today.id)} disabled={savingEdit} className="gap-1">
                  <Save className="h-3 w-3" />
                  {savingEdit ? "Speichere…" : "Speichern"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                  <X className="h-3 w-3 mr-1" />
                  Abbrechen
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <p className="font-semibold text-base leading-snug">{today.title}</p>
                <p className="text-sm text-muted-foreground mt-1">{today.category} · {today.readingTimeMin} Min · {today.createdByAi ? "KI-generiert" : "Manuell/Seed"}</p>
              </div>

              {today.safetyViolations && today.safetyViolations.length > 0 && (
                <div className="text-xs text-destructive space-y-1 bg-destructive/5 rounded-md p-3">
                  <p className="font-medium">Safety-Verletzungen:</p>
                  {today.safetyViolations.map((v, i) => <p key={i}>• {v}</p>)}
                </div>
              )}

              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span>{today.stats.reads} Leser</span>
                <span>{readRate(today)}% fertiggelesen</span>
                <span>{quizRate(today)}% Quiz</span>
                <span>{today.stats.saved} gespeichert</span>
              </div>

              <div className="flex gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={() => startEdit(today)} className="gap-1">
                  <Edit2 className="h-3 w-3" />
                  Bearbeiten
                </Button>
                {today.status !== "rejected" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleReject(today.id)}
                    className="gap-1 text-destructive border-destructive/30 hover:bg-destructive/5"
                  >
                    <XCircle className="h-3 w-3" />
                    Ablehnen
                  </Button>
                )}
                {today.status !== "published" && (
                  <Button size="sm" onClick={() => handlePublish(today.id)} className="gap-1">
                    <CheckCircle className="h-3 w-3" />
                    Veröffentlichen
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Topic settings */}
      {showSettings && (
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Zap className="h-4 w-4" />
              Themen-Priorisierung
            </h2>
            <Button size="sm" onClick={saveSettings} disabled={savingSettings} className="gap-1">
              <Save className="h-3 w-3" />
              {savingSettings ? "…" : "Speichern"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Priorisierte Themen werden bevorzugt ausgewählt. Ausgeschlossene Themen werden übersprungen.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {TOPIC_CLUSTERS.map((t) => {
              const isPrio = settings.prioritizedTopics.includes(t.id);
              const isExcluded = settings.excludedTopics.includes(t.id);
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between rounded-lg border p-2.5 text-xs ${
                    isPrio ? "border-foreground bg-foreground/5" :
                    isExcluded ? "border-destructive/30 bg-destructive/5" :
                    "border-border"
                  }`}
                >
                  <span className={`font-medium ${isPrio ? "text-foreground" : isExcluded ? "text-destructive" : "text-muted-foreground"}`}>
                    {t.label}
                  </span>
                  <div className="flex gap-1">
                    <button
                      onClick={() => toggleTopic(t.id, "prioritizedTopics")}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                        isPrio ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:bg-foreground/10"
                      }`}
                    >
                      ↑
                    </button>
                    <button
                      onClick={() => toggleTopic(t.id, "excludedTopics")}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                        isExcluded ? "bg-destructive/20 text-destructive" : "bg-muted text-muted-foreground hover:bg-destructive/10"
                      }`}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Archive table */}
      <div className="rounded-xl border border-border overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-4 border-b border-border">
          <BarChart2 className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold">Archiv</h2>
          <span className="text-xs text-muted-foreground ml-auto">{articles.length} Artikel</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Lade…</div>
        ) : articles.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Noch keine Artikel. Klicke „Heute generieren" um den ersten zu erstellen.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">Datum</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">Titel</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-muted-foreground">Kategorie</th>
                  <th className="text-center px-4 py-2.5 text-xs font-medium text-muted-foreground">Lese-Quote</th>
                  <th className="text-center px-4 py-2.5 text-xs font-medium text-muted-foreground">Quiz</th>
                  <th className="text-center px-4 py-2.5 text-xs font-medium text-muted-foreground">Gespeichert</th>
                  <th className="text-center px-4 py-2.5 text-xs font-medium text-muted-foreground">Status</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {articles.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(a.date).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "2-digit" })}
                    </td>
                    <td className="px-4 py-3">
                      {editingId === a.id ? (
                        <div className="flex gap-2">
                          <Input
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="h-7 text-xs"
                          />
                          <Button size="sm" className="h-7 px-2" onClick={() => saveEdit(a.id)} disabled={savingEdit}>
                            <Save className="h-3 w-3" />
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setEditingId(null)}>
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      ) : (
                        <span className="font-medium leading-snug line-clamp-1" title={a.title}>{a.title}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{a.category}</td>
                    <td className="px-4 py-3 text-center text-xs">
                      <span className="font-medium">{readRate(a)}%</span>
                      <span className="text-muted-foreground ml-1">({a.stats.reads})</span>
                    </td>
                    <td className="px-4 py-3 text-center text-xs">
                      {quizRate(a)}%
                    </td>
                    <td className="px-4 py-3 text-center text-xs">{a.stats.saved}</td>
                    <td className="px-4 py-3 text-center">
                      <Badge variant={a.status === "published" ? "default" : a.status === "rejected" ? "destructive" : "secondary"} className="text-[10px]">
                        {a.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1 justify-end">
                        {editingId !== a.id && (
                          <button
                            onClick={() => startEdit(a)}
                            className="p-1 rounded hover:bg-muted text-muted-foreground transition-colors"
                            title="Bearbeiten"
                          >
                            <Edit2 className="h-3 w-3" />
                          </button>
                        )}
                        {a.status === "published" && (
                          <button
                            onClick={() => handleReject(a.id)}
                            className="p-1 rounded hover:bg-destructive/10 text-destructive transition-colors"
                            title="Ablehnen"
                          >
                            <XCircle className="h-3 w-3" />
                          </button>
                        )}
                        {a.status !== "published" && (
                          <button
                            onClick={() => handlePublish(a.id)}
                            className="p-1 rounded hover:bg-muted text-muted-foreground transition-colors"
                            title="Veröffentlichen"
                          >
                            <CheckCircle className="h-3 w-3" />
                          </button>
                        )}
                      </div>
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
