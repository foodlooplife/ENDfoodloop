import { useState, useEffect } from "react";
import { useAuth } from "@clerk/react";
import { Bot, Save, RotateCcw, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

interface CoachConfig {
  systemPrompt: string;
  safetyKeywords: string;
  updatedAt: string | null;
  isDefault: boolean;
}

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function CoachPage() {
  const { getToken } = useAuth();
  const [config, setConfig] = useState<CoachConfig | null>(null);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [safetyKeywords, setSafetyKeywords] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const token = await getToken();
        const res = await fetch(`${basePath}/api/admin/coach-config`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: CoachConfig = await res.json();
        if (!cancelled) {
          setConfig(data);
          setSystemPrompt(data.systemPrompt);
          setSafetyKeywords(data.safetyKeywords);
        }
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [getToken]);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const token = await getToken();
      const res = await fetch(`${basePath}/api/admin/coach-config`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ systemPrompt, safetyKeywords }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error ?? `HTTP ${res.status}`);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    if (!config) return;
    setSystemPrompt(config.systemPrompt);
    setSafetyKeywords(config.safetyKeywords);
    setSaved(false);
    setError(null);
  }

  const isDirty = config
    ? systemPrompt !== config.systemPrompt || safetyKeywords !== config.safetyKeywords
    : false;

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold flex items-center gap-2">
              <Bot className="h-5 w-5" />
              Coach-Konfiguration
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              System-Prompt und Safety-Keywords für den AI Coach
            </p>
          </div>
          {config?.isDefault && (
            <Badge variant="outline" className="text-xs shrink-0">
              Standard-Einstellungen aktiv
            </Badge>
          )}
          {config?.updatedAt && !config.isDefault && (
            <span className="text-xs text-muted-foreground shrink-0">
              Zuletzt geändert: {new Date(config.updatedAt).toLocaleString("de-DE")}
            </span>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="h-4 w-32 bg-muted animate-pulse rounded" />
            <div className="h-64 bg-muted animate-pulse rounded-lg" />
            <div className="h-4 w-32 bg-muted animate-pulse rounded" />
            <div className="h-24 bg-muted animate-pulse rounded-lg" />
          </div>
        ) : (
          <div className="space-y-5">
            {/* System Prompt */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">System-Prompt</label>
                <span className="text-xs text-muted-foreground">
                  {systemPrompt.length} Zeichen
                </span>
              </div>
              <Textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                rows={14}
                className="font-mono text-xs resize-y"
                placeholder="System-Prompt für den Coach…"
              />
              <p className="text-xs text-muted-foreground">
                Dieser Prompt wird dem LLM als Systemanweisung vorangestellt. Er wird mit den Nutzerdaten (Score, Säulen, Treiber) kombiniert. Der Coach darf damit keine Diagnosen stellen oder Scores erfinden.
              </p>
            </div>

            {/* Safety Keywords */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Safety-Keywords</label>
              <Textarea
                value={safetyKeywords}
                onChange={(e) => setSafetyKeywords(e.target.value)}
                rows={4}
                className="font-mono text-xs resize-y"
                placeholder="suizid, selbstverletzung, …"
              />
              <p className="text-xs text-muted-foreground">
                Kommagetrennte Begriffe. Nachrichten, die einen dieser Begriffe enthalten, lösen automatisch die Safety-Antwort aus — kein LLM-Call, sofortige Intervention.
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3 pt-1">
              <Button
                onClick={handleSave}
                disabled={saving || !isDirty}
                className="gap-2"
              >
                <Save className="h-4 w-4" />
                {saving ? "Speichere…" : saved ? "Gespeichert ✓" : "Speichern"}
              </Button>
              <Button
                variant="outline"
                onClick={handleReset}
                disabled={!isDirty || saving}
                className="gap-2"
              >
                <RotateCcw className="h-4 w-4" />
                Zurücksetzen
              </Button>
            </div>
          </div>
        )}

        {/* Info box */}
        <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-2 text-xs text-muted-foreground">
          <p className="font-medium text-foreground text-sm">Wie funktioniert das?</p>
          <ul className="space-y-1 list-disc list-inside">
            <li>Der System-Prompt steuert Ton und Grenzen des AI Coach weltweit für alle Nutzer.</li>
            <li>Safety-Keywords werden geprüft, bevor die Anfrage den LLM erreicht — nie danach.</li>
            <li>Nach dem Speichern greifen neue Einstellungen bei der nächsten Coach-Anfrage.</li>
            <li>Änderungen werden im Audit-Log protokolliert.</li>
          </ul>
        </div>
    </div>
  );
}
