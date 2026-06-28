import { useState } from "react";
import { useUser } from "@clerk/react";
import { Link } from "wouter";
import {
  useGetMe,
  getGetMeQueryKey,
  useGetAdminOverview,
  useListFeatureFlags,
  useSetFeatureFlag,
  useListContentReports,
  useResolveContentReport,
  useListPrivacyRequests,
  useUpdatePrivacyRequest,
  useListPartnerRecommendations,
  useUpsertPartnerRecommendation,
  useTriggerReward,
  useListRewardTriggers,
} from "@workspace/api-client-react";
import type {
  ContentReport,
  PrivacyRequest,
  UpsertPartnerRecommendationRequestPillar,
  TriggerRewardRequestAudience,
  UpdatePrivacyRequestRequestStatus,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Lock, ShieldAlert, Loader2 } from "lucide-react";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function fmtEur(cents: number): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function GateMessage({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Icon className="h-6 w-6 text-foreground" />
          </div>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          {children}
        </CardContent>
      </Card>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
        <div className="mt-2 text-2xl font-semibold tracking-tight">{value}</div>
        {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}

function OverviewTab() {
  const { data, isLoading, isError } = useGetAdminOverview();
  if (isLoading)
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (isError || !data)
    return <p className="text-sm text-muted-foreground">KPIs konnten nicht geladen werden.</p>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Nutzer"
          value={data.usersTotal.toLocaleString("de-DE")}
          sub={`${data.usersActive30d.toLocaleString("de-DE")} aktiv (30T) · ${data.usersNewThisWeek} neu`}
        />
        <KpiCard
          label="Partner"
          value={data.partnersTotal.toLocaleString("de-DE")}
          sub={`${data.partnerActiveRecommendations} aktive Empfehlungen`}
        />
        <KpiCard
          label="Sessions"
          value={data.sessionsTotal.toLocaleString("de-DE")}
          sub={`${data.sessionsLast30d.toLocaleString("de-DE")} (30T) · ${data.sessionsCompleted} abgeschlossen`}
        />
        <KpiCard
          label="Umsatz"
          value={fmtEur(data.revenueTotalCents)}
          sub={`${fmtEur(data.revenueLast30dCents)} (30T)`}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nutzer nach Rolle</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableBody>
                {data.usersByRole.map((r) => (
                  <TableRow key={r.role}>
                    <TableCell className="font-medium">{r.role}</TableCell>
                    <TableCell className="text-right">
                      {r.count.toLocaleString("de-DE")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Umsatz nach Tier</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableBody>
                {data.revenueByTier.map((t) => (
                  <TableRow key={t.tier}>
                    <TableCell className="font-medium">{t.tier}</TableCell>
                    <TableCell className="text-right">
                      {fmtEur(t.amountCents)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Kohorten (k-Anonymität n≥10)</CardTitle>
          <CardDescription>
            Kohorten mit weniger als 10 Mitgliedern werden unterdrückt.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Kohorte</TableHead>
                <TableHead className="text-right">Mitglieder</TableHead>
                <TableHead className="text-right">Ø Score</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.cohorts.map((c) => (
                <TableRow key={c.label}>
                  <TableCell className="font-medium">{c.label}</TableCell>
                  <TableCell className="text-right">{c.members}</TableCell>
                  <TableCell className="text-right">
                    {c.suppressed ? (
                      <Badge variant="outline">unterdrückt</Badge>
                    ) : (
                      (c.avgScore ?? 0).toFixed(0)
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function ModerationTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useListContentReports();
  const resolve = useResolveContentReport();
  const [notes, setNotes] = useState<Record<string, string>>({});

  function act(report: ContentReport, action: "resolved" | "dismissed") {
    resolve.mutate(
      { id: report.id, data: { action, note: notes[report.id] || null } },
      {
        onSuccess: () => {
          qc.invalidateQueries();
          toast({ title: "Meldung bearbeitet", description: report.targetType });
        },
        onError: () =>
          toast({ title: "Fehler", description: "Aktion fehlgeschlagen." }),
      },
    );
  }

  if (isLoading)
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );

  const open = (data ?? []).filter((r) => r.status === "open");
  const closed = (data ?? []).filter((r) => r.status !== "open");

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Offene Meldungen ({open.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {open.length === 0 && (
            <p className="text-sm text-muted-foreground">Keine offenen Meldungen.</p>
          )}
          {open.map((r) => (
            <div key={r.id} className="rounded-lg border border-border p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{r.targetType}</Badge>
                    <span className="text-sm font-medium">{r.reason}</span>
                  </div>
                  {r.excerpt && (
                    <p className="mt-2 text-sm text-muted-foreground">„{r.excerpt}"</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {fmtDate(r.createdAt)} · {r.targetId}
                  </p>
                </div>
              </div>
              <Textarea
                placeholder="Notiz (optional)"
                className="mt-3"
                value={notes[r.id] ?? ""}
                onChange={(e) =>
                  setNotes((n) => ({ ...n, [r.id]: e.target.value }))
                }
              />
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  onClick={() => act(r, "resolved")}
                  disabled={resolve.isPending}
                >
                  Entfernen
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => act(r, "dismissed")}
                  disabled={resolve.isPending}
                >
                  Verwerfen
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {closed.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bearbeitet ({closed.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Typ</TableHead>
                  <TableHead>Grund</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Bearbeitet</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {closed.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{r.targetType}</TableCell>
                    <TableCell>{r.reason}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{r.status}</Badge>
                    </TableCell>
                    <TableCell>{fmtDate(r.resolvedAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const PRIVACY_STATUSES: UpdatePrivacyRequestRequestStatus[] = [
  "open",
  "in_progress",
  "completed",
];

function PrivacyTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useListPrivacyRequests();
  const update = useUpdatePrivacyRequest();

  function setStatus(req: PrivacyRequest, status: UpdatePrivacyRequestRequestStatus) {
    update.mutate(
      { id: req.id, data: { status, note: req.note ?? null } },
      {
        onSuccess: () => {
          qc.invalidateQueries();
          toast({ title: "Status aktualisiert", description: req.type });
        },
        onError: () =>
          toast({ title: "Fehler", description: "Aktualisierung fehlgeschlagen." }),
      },
    );
  }

  if (isLoading)
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );

  const rows = data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Datenschutzanfragen (DSGVO)</CardTitle>
        <CardDescription>
          Auskunft, Berichtigung, Löschung und Datenübertragbarkeit.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Typ</TableHead>
              <TableHead>Betroffene/r</TableHead>
              <TableHead>Eingegangen</TableHead>
              <TableHead>Fällig</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  Keine offenen Anfragen.
                </TableCell>
              </TableRow>
            )}
            {rows.map((req) => (
              <TableRow key={req.id}>
                <TableCell className="font-medium">{req.type}</TableCell>
                <TableCell className="text-muted-foreground">
                  {req.subjectEmail ?? req.userId ?? "—"}
                </TableCell>
                <TableCell>{fmtDate(req.createdAt)}</TableCell>
                <TableCell>{fmtDate(req.dueAt)}</TableCell>
                <TableCell>
                  <Select
                    value={req.status}
                    onValueChange={(v) =>
                      setStatus(req, v as UpdatePrivacyRequestRequestStatus)
                    }
                  >
                    <SelectTrigger className="w-[150px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIVACY_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function FeatureFlagsTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useListFeatureFlags();
  const setFlag = useSetFeatureFlag();

  function toggle(key: string, enabled: boolean, label: string) {
    setFlag.mutate(
      { key, data: { enabled } },
      {
        onSuccess: () => {
          qc.invalidateQueries();
          toast({
            title: enabled ? "Aktiviert" : "Deaktiviert",
            description: label,
          });
        },
        onError: () =>
          toast({ title: "Fehler", description: "Umschalten fehlgeschlagen." }),
      },
    );
  }

  if (isLoading)
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Feature-Flags</CardTitle>
        <CardDescription>
          Server-persistierte Schalter für ausgerollte Funktionen.
        </CardDescription>
      </CardHeader>
      <CardContent className="divide-y divide-border">
        {(data ?? []).map((flag) => (
          <div
            key={flag.key}
            className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
          >
            <div>
              <div className="font-medium">{flag.label}</div>
              {flag.description && (
                <div className="text-sm text-muted-foreground">
                  {flag.description}
                </div>
              )}
              <div className="mt-1 text-xs text-muted-foreground">
                {flag.key} · zuletzt {fmtDate(flag.updatedAt)}
              </div>
            </div>
            <Switch
              checked={flag.enabled}
              disabled={setFlag.isPending}
              onCheckedChange={(c) => toggle(flag.key, c, flag.label)}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

const PILLARS: UpsertPartnerRecommendationRequestPillar[] = [
  "recover",
  "move",
  "fuel",
  "mind",
];
const AUDIENCES: TriggerRewardRequestAudience[] = [
  "all",
  "new_users",
  "at_risk",
  "partner_bookers",
];

function RecommendationsTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: recos, isLoading } = useListPartnerRecommendations();
  const { data: triggers } = useListRewardTriggers();
  const upsert = useUpsertPartnerRecommendation();
  const trigger = useTriggerReward();

  const [form, setForm] = useState({
    partnerId: "",
    partnerName: "",
    pillar: "recover" as UpsertPartnerRecommendationRequestPillar,
    headline: "",
    blurb: "",
    rank: 1,
  });
  const [reward, setReward] = useState({
    ruleId: "booking",
    audience: "all" as TriggerRewardRequestAudience,
    note: "",
  });

  function submitReco() {
    if (!form.partnerId || !form.partnerName || !form.headline) {
      toast({ title: "Unvollständig", description: "Partner-ID, Name und Headline sind erforderlich." });
      return;
    }
    upsert.mutate(
      {
        data: {
          partnerId: form.partnerId,
          partnerName: form.partnerName,
          pillar: form.pillar,
          headline: form.headline,
          blurb: form.blurb || null,
          rank: form.rank,
          active: true,
        },
      },
      {
        onSuccess: () => {
          qc.invalidateQueries();
          toast({ title: "Empfehlung gespeichert", description: form.partnerName });
          setForm({ partnerId: "", partnerName: "", pillar: "recover", headline: "", blurb: "", rank: 1 });
        },
        onError: () =>
          toast({ title: "Fehler", description: "Speichern fehlgeschlagen." }),
      },
    );
  }

  function toggleActive(id: string, current: { partnerId: string; partnerName: string; pillar: string; headline: string; blurb?: string | null; rank: number; active: boolean }) {
    upsert.mutate(
      {
        data: {
          id,
          partnerId: current.partnerId,
          partnerName: current.partnerName,
          pillar: current.pillar as UpsertPartnerRecommendationRequestPillar,
          headline: current.headline,
          blurb: current.blurb ?? null,
          rank: current.rank,
          active: !current.active,
        },
      },
      {
        onSuccess: () => qc.invalidateQueries(),
      },
    );
  }

  function submitReward() {
    trigger.mutate(
      { data: { ruleId: reward.ruleId, audience: reward.audience, note: reward.note || null } },
      {
        onSuccess: () => {
          qc.invalidateQueries();
          toast({ title: "Reward ausgelöst", description: `${reward.ruleId} · ${reward.audience}` });
          setReward({ ruleId: "booking", audience: "all", note: "" });
        },
        onError: () =>
          toast({ title: "Fehler", description: "Reward fehlgeschlagen." }),
      },
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Partner-Empfehlung kuratieren</CardTitle>
          <CardDescription>
            Empfehlungen werden in der App nach schwächstem Pillar gerankt.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              placeholder="Partner-ID"
              value={form.partnerId}
              onChange={(e) => setForm((f) => ({ ...f, partnerId: e.target.value }))}
            />
            <Input
              placeholder="Partner-Name"
              value={form.partnerName}
              onChange={(e) => setForm((f) => ({ ...f, partnerName: e.target.value }))}
            />
          </div>
          <Input
            placeholder="Headline"
            value={form.headline}
            onChange={(e) => setForm((f) => ({ ...f, headline: e.target.value }))}
          />
          <Textarea
            placeholder="Beschreibung (optional)"
            value={form.blurb}
            onChange={(e) => setForm((f) => ({ ...f, blurb: e.target.value }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              value={form.pillar}
              onValueChange={(v) =>
                setForm((f) => ({ ...f, pillar: v as UpsertPartnerRecommendationRequestPillar }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PILLARS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="number"
              min={1}
              placeholder="Rang"
              value={form.rank}
              onChange={(e) => setForm((f) => ({ ...f, rank: Number(e.target.value) || 1 }))}
            />
          </div>
          <Button onClick={submitReco} disabled={upsert.isPending}>
            Empfehlung speichern
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Kuratierte Empfehlungen</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partner</TableHead>
                  <TableHead>Pillar</TableHead>
                  <TableHead>Headline</TableHead>
                  <TableHead className="text-right">Rang</TableHead>
                  <TableHead className="text-right">Aktiv</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(recos ?? []).length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      Noch keine Empfehlungen kuratiert.
                    </TableCell>
                  </TableRow>
                )}
                {(recos ?? []).map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.partnerName}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{r.pillar}</Badge>
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate">{r.headline}</TableCell>
                    <TableCell className="text-right">{r.rank}</TableCell>
                    <TableCell className="text-right">
                      <Switch
                        checked={r.active}
                        disabled={upsert.isPending}
                        onCheckedChange={() => toggleActive(r.id, r)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Reward auslösen</CardTitle>
          <CardDescription>
            Vergibt Punkte gemäß FoodLoop-Rewards-Regeln an eine Zielgruppe.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              placeholder="Regel-ID (z. B. booking)"
              value={reward.ruleId}
              onChange={(e) => setReward((r) => ({ ...r, ruleId: e.target.value }))}
            />
            <Select
              value={reward.audience}
              onValueChange={(v) =>
                setReward((r) => ({ ...r, audience: v as TriggerRewardRequestAudience }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUDIENCES.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Textarea
            placeholder="Notiz (optional)"
            value={reward.note}
            onChange={(e) => setReward((r) => ({ ...r, note: e.target.value }))}
          />
          <Button onClick={submitReward} disabled={trigger.isPending}>
            Reward auslösen
          </Button>

          {(triggers ?? []).length > 0 && (
            <div className="pt-4">
              <div className="mb-2 text-sm font-medium">Letzte Auslösungen</div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Regel</TableHead>
                    <TableHead>Zielgruppe</TableHead>
                    <TableHead className="text-right">Punkte</TableHead>
                    <TableHead>Datum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(triggers ?? []).map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.label}</TableCell>
                      <TableCell>{t.audience}</TableCell>
                      <TableCell className="text-right">{t.points}</TableCell>
                      <TableCell>{fmtDate(t.createdAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminPage() {
  const { isLoaded, isSignedIn } = useUser();
  const { data: me, isLoading: meLoading } = useGetMe({
    query: { queryKey: getGetMeQueryKey(), enabled: !!isSignedIn },
  });

  if (!isLoaded || (isSignedIn && meLoading)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <GateMessage icon={Lock} title="Anmeldung erforderlich">
        <p>Das Admin-Dashboard ist nur für angemeldete Administrator:innen zugänglich.</p>
        <Button asChild>
          <Link href="/sign-in">Anmelden</Link>
        </Button>
      </GateMessage>
    );
  }

  if (me?.role !== "admin") {
    return (
      <GateMessage icon={ShieldAlert} title="Admin-Zugriff erforderlich">
        <p>
          Dein Konto ({me?.email}) hat keine Administrator-Rechte. Wende dich an
          dein FoodLoop-Team, um freigeschaltet zu werden.
        </p>
      </GateMessage>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Admin-Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Aggregierte Kennzahlen, Moderation, Datenschutz und Betrieb.
        </p>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="overview">Übersicht</TabsTrigger>
          <TabsTrigger value="moderation">Moderation</TabsTrigger>
          <TabsTrigger value="privacy">Datenschutz</TabsTrigger>
          <TabsTrigger value="flags">Feature-Flags</TabsTrigger>
          <TabsTrigger value="reco">Empfehlungen & Rewards</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-6">
          <OverviewTab />
        </TabsContent>
        <TabsContent value="moderation" className="mt-6">
          <ModerationTab />
        </TabsContent>
        <TabsContent value="privacy" className="mt-6">
          <PrivacyTab />
        </TabsContent>
        <TabsContent value="flags" className="mt-6">
          <FeatureFlagsTab />
        </TabsContent>
        <TabsContent value="reco" className="mt-6">
          <RecommendationsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
