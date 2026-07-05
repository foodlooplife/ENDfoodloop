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
  useListPartnerApplications,
  useGetPartnerApplication,
  useApprovePartnerApplication,
  useRejectPartnerApplication,
  useRequestPartnerApplicationInfo,
  useAddPartnerApplicationNote,
  getListPartnerApplicationsQueryKey,
  getGetPartnerApplicationQueryKey,
} from "@workspace/api-client-react";
import type {
  ContentReport,
  PrivacyRequest,
  UpsertPartnerRecommendationRequestPillar,
  TriggerRewardRequestAudience,
  UpdatePrivacyRequestRequestStatus,
  PartnerApplicationSummary,
  PartnerApplicationDetail,
  RejectPartnerInputReason,
  RequestPartnerInfoInputReasonsItem,
  ListPartnerApplicationsParams,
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
import { BrandLoading } from "@/components/brand";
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

// ─── Status helpers ────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  pending_review: "In Prüfung",
  approved: "Genehmigt",
  needs_more_info: "Nachbesserung",
  rejected: "Abgelehnt",
  draft: "Entwurf",
};

const PARTNER_TYPE_LABEL: Record<string, string> = {
  gym: "Fitnessstudio",
  run_club: "Run Club",
  yoga_studio: "Yoga-Studio",
  supplement_brand: "Supplement-Marke",
  food_brand: "Food-Marke",
  recovery_studio: "Recovery-Studio",
  lab: "Labor",
  physiotherapist: "Physiotherapie",
  sports_medicine: "Sportmedizin",
  dietitian: "Ernährungsberatung",
  coach: "Coach",
  meditation_app: "Meditation",
  other: "Sonstiges",
};

const REJECTION_REASONS: { value: string; label: string }[] = [
  { value: "incomplete_information", label: "Unvollständige Angaben" },
  { value: "documents_missing", label: "Fehlende Unterlagen" },
  { value: "does_not_fit_positioning", label: "Passt nicht zur Positionierung" },
  { value: "compliance_risk", label: "Compliance-Risiko" },
  { value: "misleading_claims", label: "Irreführende Aussagen" },
  { value: "not_enough_verification", label: "Unzureichende Verifizierung" },
  { value: "other", label: "Sonstiges" },
];

const NEEDS_INFO_REASONS: { value: string; label: string }[] = [
  { value: "missing_business_registration", label: "Gewerbeanmeldung fehlt" },
  { value: "missing_certification", label: "Zertifizierung fehlt" },
  { value: "missing_product_documents", label: "Produktdokumente fehlen" },
  { value: "missing_profile_information", label: "Profilangaben unvollständig" },
  { value: "unclear_offer_description", label: "Angebotsbeschreibung unklar" },
  { value: "compliance_confirmation_missing", label: "Compliance-Bestätigung fehlt" },
  { value: "other", label: "Sonstiges" },
];

function statusBadge(status: string) {
  const label = STATUS_LABEL[status] ?? status;
  const cls =
    status === "approved"
      ? "bg-black text-white border-black"
      : status === "pending_review"
        ? "bg-gray-100 text-gray-700 border-gray-300"
        : status === "needs_more_info"
          ? "bg-gray-200 text-gray-800 border-gray-400"
          : "bg-white text-gray-500 border-gray-200";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${cls}`}>
      {label}
    </span>
  );
}

// ─── Detail panel ──────────────────────────────────────────────────────────

function derivePillarFromApplication(
  supportedPillars: string[],
  partnerType: string,
): UpsertPartnerRecommendationRequestPillar {
  const valid: UpsertPartnerRecommendationRequestPillar[] = ["recover", "move", "fuel", "mind"];
  const first = supportedPillars.find((p): p is UpsertPartnerRecommendationRequestPillar =>
    valid.includes(p as UpsertPartnerRecommendationRequestPillar),
  );
  if (first) return first;
  switch (partnerType) {
    case "yoga_studio":
    case "recovery_studio":
    case "physiotherapist":
    case "lab":
    case "sports_medicine":
    case "meditation_app":
      return "recover";
    case "supplement_brand":
    case "food_brand":
    case "dietitian":
      return "fuel";
    default:
      return "move";
  }
}

function ApplicationDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: app, isLoading } = useGetPartnerApplication(id, {
    query: { queryKey: getGetPartnerApplicationQueryKey(id), enabled: !!id },
  });

  const [panel, setPanel] = useState<"approve" | "reject" | "needs_info" | "note" | null>(null);
  const [noteBody, setNoteBody] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [rejectNote, setRejectNote] = useState("");
  const [rejectMsg, setRejectMsg] = useState("");
  const [needsReasons, setNeedsReasons] = useState<string[]>([]);
  const [needsNote, setNeedsNote] = useState("");
  const [needsMsg, setNeedsMsg] = useState("");
  const [approveNote, setApproveNote] = useState("");
  const [publishedToConnect, setPublishedToConnect] = useState(false);

  const publishMutation = useUpsertPartnerRecommendation({
    mutation: {
      onSuccess: () => {
        toast({ title: "In Connect veröffentlicht", description: "Partner erscheint jetzt im App Connect-Tab." });
        setPublishedToConnect(true);
        void qc.invalidateQueries();
      },
      onError: () => {
        toast({ title: "Fehler", description: "Veröffentlichung fehlgeschlagen." });
      },
    },
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: getListPartnerApplicationsQueryKey() });
    void qc.invalidateQueries({ queryKey: getGetPartnerApplicationQueryKey(id) });
  };

  const approveMutation = useApprovePartnerApplication({
    mutation: {
      onSuccess: () => {
        toast({ title: "Bewerbung genehmigt" });
        setPanel(null);
        invalidate();
      },
    },
  });

  const rejectMutation = useRejectPartnerApplication({
    mutation: {
      onSuccess: () => {
        toast({ title: "Bewerbung abgelehnt" });
        setPanel(null);
        invalidate();
      },
    },
  });

  const needsInfoMutation = useRequestPartnerApplicationInfo({
    mutation: {
      onSuccess: () => {
        toast({ title: "Nachbesserung angefordert" });
        setPanel(null);
        invalidate();
      },
    },
  });

  const noteMutation = useAddPartnerApplicationNote({
    mutation: {
      onSuccess: () => {
        toast({ title: "Notiz gespeichert" });
        setNoteBody("");
        setPanel(null);
        invalidate();
      },
    },
  });

  if (isLoading)
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );

  if (!app)
    return <p className="text-sm text-muted-foreground py-8 text-center">Nicht gefunden.</p>;

  const detail = app as PartnerApplicationDetail;
  const isClosed = detail.status === "approved" || detail.status === "rejected";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold">{detail.companyName}</h3>
          <p className="text-sm text-muted-foreground">
            {PARTNER_TYPE_LABEL[detail.partnerType] ?? detail.partnerType} · {detail.city},{" "}
            {detail.country}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {statusBadge(detail.status)}
          <Button size="sm" variant="outline" onClick={onClose}>
            ✕
          </Button>
        </div>
      </div>

      {/* Key info grid */}
      <div className="grid grid-cols-2 gap-3 text-sm">
        {[
          ["Ansprechpartner", detail.contactPerson],
          ["E-Mail", detail.email],
          ["Telefon", detail.phone ?? "—"],
          ["Website", detail.website ?? "—"],
          ["Instagram", detail.instagram ?? "—"],
          ["Eingereicht", fmtDate(detail.submittedAt)],
          ["Geprüft", fmtDate(detail.reviewedAt)],
          ["Erstellt", fmtDate(detail.createdAt)],
        ].map(([label, value]) => (
          <div key={label} className="space-y-0.5">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="font-medium break-all">{value}</p>
          </div>
        ))}
      </div>

      {/* Offer description */}
      <div>
        <p className="text-xs text-muted-foreground mb-1">Angebotsbeschreibung</p>
        <p className="text-sm bg-gray-50 rounded p-3 border">{detail.offerDescription}</p>
      </div>

      {/* Pillars */}
      {detail.supportedPillars?.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-1">Gesundheitsbereiche</p>
          <div className="flex flex-wrap gap-1">
            {detail.supportedPillars.map((p) => (
              <span key={p} className="px-2 py-0.5 rounded-full bg-black text-white text-xs">
                {p}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Documents */}
      {detail.documents?.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-1">Dokumente</p>
          <ul className="space-y-1">
            {detail.documents.map((d, i) => (
              <li key={i} className="text-sm">
                <a
                  href={d.url}
                  target="_blank"
                  rel="noreferrer"
                  className="underline text-gray-700"
                >
                  {d.name ?? d.url}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Rejection reason */}
      {detail.status === "rejected" && detail.rejectionReason && (
        <div className="bg-gray-50 rounded p-3 border text-sm">
          <p className="text-xs text-muted-foreground mb-1">Ablehnungsgrund</p>
          <p>{REJECTION_REASONS.find((r) => r.value === detail.rejectionReason)?.label ?? detail.rejectionReason}</p>
          {detail.rejectionNote && <p className="mt-1 text-muted-foreground">{detail.rejectionNote}</p>}
        </div>
      )}

      {/* Needs-info reasons */}
      {detail.status === "needs_more_info" && detail.needsInfoReasons?.length > 0 && (
        <div className="bg-gray-50 rounded p-3 border text-sm">
          <p className="text-xs text-muted-foreground mb-1">Fehlende Informationen</p>
          <ul className="list-disc list-inside space-y-0.5">
            {detail.needsInfoReasons.map((r) => (
              <li key={r}>{NEEDS_INFO_REASONS.find((x) => x.value === r)?.label ?? r}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Admin notes */}
      {detail.notes?.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-2">Interne Notizen</p>
          <div className="space-y-2">
            {detail.notes.map((n) => (
              <div key={n.id} className="bg-gray-50 border rounded p-3 text-sm">
                <p className="text-muted-foreground text-xs mb-1">{fmtDate(n.createdAt)}</p>
                <p>{n.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action panels */}
      {!isClosed && (
        <div className="pt-2 border-t space-y-3">
          {panel === null && (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="bg-black text-white hover:bg-gray-800"
                onClick={() => setPanel("approve")}
              >
                Genehmigen
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPanel("needs_info")}>
                Nachbesserung
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPanel("reject")}>
                Ablehnen
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPanel("note")}>
                + Notiz
              </Button>
            </div>
          )}

          {panel === "approve" && (
            <div className="border rounded p-4 space-y-3 bg-gray-50">
              <p className="text-sm font-medium">Bewerbung genehmigen</p>
              <Textarea
                placeholder="Optionale interne Notiz …"
                value={approveNote}
                onChange={(e) => setApproveNote(e.target.value)}
                rows={2}
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="bg-black text-white hover:bg-gray-800"
                  disabled={approveMutation.isPending}
                  onClick={() =>
                    approveMutation.mutate({
                      id,
                      data: { note: approveNote || undefined },
                    })
                  }
                >
                  Bestätigen
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>
                  Abbrechen
                </Button>
              </div>
            </div>
          )}

          {panel === "reject" && (
            <div className="border rounded p-4 space-y-3 bg-gray-50">
              <p className="text-sm font-medium">Bewerbung ablehnen</p>
              <Select value={rejectReason} onValueChange={setRejectReason}>
                <SelectTrigger>
                  <SelectValue placeholder="Ablehnungsgrund wählen *" />
                </SelectTrigger>
                <SelectContent>
                  {REJECTION_REASONS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Textarea
                placeholder="Interne Notiz (optional)"
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                rows={2}
              />
              <Textarea
                placeholder="Nachricht an Bewerber (optional)"
                value={rejectMsg}
                onChange={(e) => setRejectMsg(e.target.value)}
                rows={2}
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!rejectReason || rejectMutation.isPending}
                  onClick={() =>
                    rejectMutation.mutate({
                      id,
                      data: {
                        reason: rejectReason as RejectPartnerInputReason,
                        note: rejectNote || undefined,
                        externalMessage: rejectMsg || undefined,
                      },
                    })
                  }
                >
                  Ablehnen bestätigen
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>
                  Abbrechen
                </Button>
              </div>
            </div>
          )}

          {panel === "needs_info" && (
            <div className="border rounded p-4 space-y-3 bg-gray-50">
              <p className="text-sm font-medium">Nachbesserung anfordern</p>
              <div className="space-y-1">
                {NEEDS_INFO_REASONS.map((r) => (
                  <label key={r.value} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={needsReasons.includes(r.value)}
                      onChange={() =>
                        setNeedsReasons((prev) =>
                          prev.includes(r.value)
                            ? prev.filter((x) => x !== r.value)
                            : [...prev, r.value],
                        )
                      }
                      className="rounded border-gray-300"
                    />
                    {r.label}
                  </label>
                ))}
              </div>
              <Textarea
                placeholder="Interne Notiz (optional)"
                value={needsNote}
                onChange={(e) => setNeedsNote(e.target.value)}
                rows={2}
              />
              <Textarea
                placeholder="Nachricht an Bewerber (optional)"
                value={needsMsg}
                onChange={(e) => setNeedsMsg(e.target.value)}
                rows={2}
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={needsReasons.length === 0 || needsInfoMutation.isPending}
                  onClick={() =>
                    needsInfoMutation.mutate({
                      id,
                      data: {
                        reasons: needsReasons as RequestPartnerInfoInputReasonsItem[],
                        note: needsNote || undefined,
                        externalMessage: needsMsg || undefined,
                      },
                    })
                  }
                >
                  Anforderung senden
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>
                  Abbrechen
                </Button>
              </div>
            </div>
          )}

          {panel === "note" && (
            <div className="border rounded p-4 space-y-3 bg-gray-50">
              <p className="text-sm font-medium">Interne Notiz hinzufügen</p>
              <Textarea
                placeholder="Notiz …"
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                rows={3}
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!noteBody.trim() || noteMutation.isPending}
                  onClick={() => noteMutation.mutate({ id, data: { body: noteBody.trim() } })}
                >
                  Speichern
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>
                  Abbrechen
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── In Connect veröffentlichen (approved partners only) ── */}
      {detail.status === "approved" && (
        <div className="pt-4 border-t">
          <p className="text-xs text-muted-foreground mb-2">CONNECT-TAB</p>
          {publishedToConnect ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black text-white text-xs font-medium">
                ✓ In Connect veröffentlicht
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Publiziert diesen Partner sofort im Connect-Tab der App (für alle Nutzer sichtbar).
              </p>
              <Button
                size="sm"
                className="bg-black text-white hover:bg-gray-800"
                disabled={publishMutation.isPending}
                onClick={() => {
                  const pillar = derivePillarFromApplication(
                    detail.supportedPillars ?? [],
                    detail.partnerType,
                  );
                  publishMutation.mutate({
                    data: {
                      partnerId: id,
                      partnerName: detail.companyName,
                      pillar,
                      headline: `${detail.companyName} · ${detail.city}`,
                      blurb: detail.offerDescription ?? null,
                      rank: 0,
                      active: true,
                    },
                  });
                }}
              >
                {publishMutation.isPending ? "Wird veröffentlicht …" : "In Connect veröffentlichen"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── PartnerApplicationsTab ────────────────────────────────────────────────

function PartnerApplicationsTab() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const params: ListPartnerApplicationsParams | undefined =
    statusFilter !== "all"
      ? { status: statusFilter as ListPartnerApplicationsParams["status"] }
      : undefined;
  const { data: apps, isLoading } = useListPartnerApplications(params, {
    query: { queryKey: getListPartnerApplicationsQueryKey(params) },
  });

  const filtered = (apps ?? []).filter((a) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      a.companyName.toLowerCase().includes(q) ||
      a.contactPerson.toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q) ||
      a.city.toLowerCase().includes(q)
    );
  });

  const counts = (apps ?? []).reduce<Record<string, number>>((acc, a) => {
    acc[a.status] = (acc[a.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      {/* Left: list */}
      <div className={selectedId ? "lg:col-span-2" : "lg:col-span-5"}>
        {/* Stats strip */}
        <div className="flex flex-wrap gap-3 mb-4">
          {(["pending_review", "approved", "needs_more_info", "rejected"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(statusFilter === s ? "all" : s)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                statusFilter === s
                  ? "bg-black text-white border-black"
                  : "bg-white border-gray-200 text-gray-600 hover:border-gray-400"
              }`}
            >
              {STATUS_LABEL[s]} {counts[s] != null ? `(${counts[s]})` : ""}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="mb-4">
          <Input
            placeholder="Suchen nach Name, E-Mail, Stadt …"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Table */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-10">
            Keine Bewerbungen gefunden.
          </p>
        ) : (
          <div className="rounded-2xl border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Unternehmen</TableHead>
                  <TableHead>Typ</TableHead>
                  <TableHead>Stadt</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Eingereicht</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((a) => (
                  <TableRow
                    key={a.id}
                    className={`cursor-pointer hover:bg-gray-50 ${selectedId === a.id ? "bg-gray-100" : ""}`}
                    onClick={() => setSelectedId(selectedId === a.id ? null : a.id)}
                  >
                    <TableCell className="font-medium">
                      <div>{a.companyName}</div>
                      <div className="text-xs text-muted-foreground">{a.contactPerson}</div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {PARTNER_TYPE_LABEL[a.partnerType] ?? a.partnerType}
                    </TableCell>
                    <TableCell className="text-sm">{a.city}</TableCell>
                    <TableCell>{statusBadge(a.status)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {fmtDate(a.submittedAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Right: detail panel */}
      {selectedId && (
        <div className="lg:col-span-3">
          <Card>
            <CardContent className="pt-6">
              <ApplicationDetail id={selectedId} onClose={() => setSelectedId(null)} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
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

  const pendingParams: ListPartnerApplicationsParams = { status: "pending_review" };
  const { data: pendingApps } = useListPartnerApplications(pendingParams, {
    query: {
      queryKey: getListPartnerApplicationsQueryKey(pendingParams),
      enabled: !!isSignedIn && me?.role === "admin",
      refetchInterval: 60_000,
    },
  });
  const pendingCount = pendingApps?.length ?? 0;

  if (!isLoaded || (isSignedIn && meLoading)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <BrandLoading />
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
          <TabsTrigger value="bewerbungen" className="flex items-center gap-1.5">
            Bewerbungen
            {pendingCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-black px-1 text-[10px] font-semibold leading-none text-white">
                {pendingCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="moderation">Moderation</TabsTrigger>
          <TabsTrigger value="privacy">Datenschutz</TabsTrigger>
          <TabsTrigger value="flags">Feature-Flags</TabsTrigger>
          <TabsTrigger value="reco">Empfehlungen & Rewards</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-6">
          <OverviewTab />
        </TabsContent>
        <TabsContent value="bewerbungen" className="mt-6">
          <PartnerApplicationsTab />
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
