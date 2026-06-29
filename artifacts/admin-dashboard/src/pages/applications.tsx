import { useState } from "react";
import {
  useListPartnerApplications,
  useGetPartnerApplication,
  useApprovePartnerApplication,
  useRejectPartnerApplication,
  useRequestPartnerApplicationInfo,
  useAddPartnerApplicationNote,
  useUpsertPartnerRecommendation,
  getListPartnerApplicationsQueryKey,
  getGetPartnerApplicationQueryKey,
} from "@workspace/api-client-react";
import type {
  PartnerApplicationSummary,
  PartnerApplicationDetail,
  RejectPartnerInputReason,
  RequestPartnerInfoInputReasonsItem,
  UpsertPartnerRecommendationRequestPillar,
  ListPartnerApplicationsParams,
} from "@workspace/api-client-react";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const STATUS_LABEL: Record<string, string> = {
  pending_review: "In Prüfung",
  approved: "Genehmigt",
  needs_more_info: "Nachbesserung",
  rejected: "Abgelehnt",
  draft: "Entwurf",
  suspended: "Gesperrt",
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
  return (
    <Badge
      variant="outline"
      className={
        status === "approved"
          ? "bg-black text-white border-black"
          : status === "pending_review"
            ? "bg-gray-100 text-gray-700 border-gray-300"
            : status === "needs_more_info"
              ? "bg-gray-200 text-gray-800 border-gray-400"
              : "text-muted-foreground"
      }
    >
      {label}
    </Badge>
  );
}

function derivePillar(pillars: string[], type: string): UpsertPartnerRecommendationRequestPillar {
  const valid: UpsertPartnerRecommendationRequestPillar[] = ["recover", "move", "fuel", "mind"];
  const first = pillars.find((p): p is UpsertPartnerRecommendationRequestPillar =>
    valid.includes(p as UpsertPartnerRecommendationRequestPillar),
  );
  if (first) return first;
  if (["yoga_studio", "recovery_studio", "physiotherapist", "lab", "sports_medicine", "meditation_app"].includes(type)) return "recover";
  if (["supplement_brand", "food_brand", "dietitian"].includes(type)) return "fuel";
  return "move";
}

function DetailPanel({ id, onClose }: { id: string; onClose: () => void }) {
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
  const [published, setPublished] = useState(false);

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: getListPartnerApplicationsQueryKey() });
    void qc.invalidateQueries({ queryKey: getGetPartnerApplicationQueryKey(id) });
  };

  const publishMutation = useUpsertPartnerRecommendation({
    mutation: {
      onSuccess: () => { toast({ title: "In Connect veröffentlicht." }); setPublished(true); void qc.invalidateQueries(); },
      onError: () => toast({ title: "Fehler bei Veröffentlichung." }),
    },
  });
  const approveMutation = useApprovePartnerApplication({
    mutation: { onSuccess: () => { toast({ title: "Genehmigt." }); setPanel(null); invalidate(); } },
  });
  const rejectMutation = useRejectPartnerApplication({
    mutation: { onSuccess: () => { toast({ title: "Abgelehnt." }); setPanel(null); invalidate(); } },
  });
  const needsInfoMutation = useRequestPartnerApplicationInfo({
    mutation: { onSuccess: () => { toast({ title: "Nachbesserung angefordert." }); setPanel(null); invalidate(); } },
  });
  const noteMutation = useAddPartnerApplicationNote({
    mutation: {
      onSuccess: () => { toast({ title: "Notiz gespeichert." }); setNoteBody(""); setPanel(null); invalidate(); },
    },
  });

  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (!app) return <p className="text-sm text-muted-foreground py-8 text-center">Nicht gefunden.</p>;

  const detail = app as PartnerApplicationDetail;
  const isClosed = detail.status === "approved" || detail.status === "rejected";

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{detail.companyName}</h3>
          <p className="text-sm text-muted-foreground">
            {PARTNER_TYPE_LABEL[detail.partnerType] ?? detail.partnerType} · {detail.city}, {detail.country}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {statusBadge(detail.status)}
          <button onClick={onClose} className="rounded-md p-1 hover:bg-muted transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        {([
          ["Ansprechpartner", detail.contactPerson],
          ["E-Mail", detail.email],
          ["Telefon", detail.phone ?? "—"],
          ["Website", detail.website ?? "—"],
          ["Eingereicht", fmtDate(detail.submittedAt)],
          ["Erstellt", fmtDate(detail.createdAt)],
        ] as [string, string][]).map(([label, value]) => (
          <div key={label} className="space-y-0.5">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="font-medium break-all">{value}</p>
          </div>
        ))}
      </div>

      <div>
        <p className="text-xs text-muted-foreground mb-1">Angebotsbeschreibung</p>
        <p className="text-sm bg-muted/40 rounded-lg p-3 border border-border">{detail.offerDescription}</p>
      </div>

      {detail.supportedPillars?.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-1">Gesundheitsbereiche</p>
          <div className="flex flex-wrap gap-1">
            {detail.supportedPillars.map((p) => (
              <Badge key={p} className="bg-black text-white border-0 capitalize">{p}</Badge>
            ))}
          </div>
        </div>
      )}

      {detail.documents?.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-1">Dokumente</p>
          <ul className="space-y-1">
            {detail.documents.map((d, i) => (
              <li key={i} className="text-sm">
                <a href={d.url} target="_blank" rel="noreferrer" className="underline text-foreground">
                  {d.name ?? d.url}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {detail.notes?.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-2">Interne Notizen</p>
          <div className="space-y-2">
            {detail.notes.map((n) => (
              <div key={n.id} className="bg-muted/40 border border-border rounded-lg p-3 text-sm">
                <p className="text-xs text-muted-foreground mb-1">{fmtDate(n.createdAt)}</p>
                <p>{n.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action area */}
      {!isClosed && (
        <div className="pt-3 border-t border-border space-y-3">
          {panel === null && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="bg-black text-white hover:bg-gray-800" onClick={() => setPanel("approve")}>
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
            <div className="border border-border rounded-lg p-4 space-y-3 bg-muted/30">
              <p className="text-sm font-medium">Bewerbung genehmigen</p>
              <Textarea placeholder="Optionale interne Notiz …" value={approveNote} onChange={(e) => setApproveNote(e.target.value)} rows={2} />
              <div className="flex gap-2">
                <Button size="sm" className="bg-black text-white hover:bg-gray-800" disabled={approveMutation.isPending}
                  onClick={() => approveMutation.mutate({ id, data: { note: approveNote || undefined } })}>
                  Bestätigen
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>Abbrechen</Button>
              </div>
            </div>
          )}

          {panel === "reject" && (
            <div className="border border-border rounded-lg p-4 space-y-3 bg-muted/30">
              <p className="text-sm font-medium">Bewerbung ablehnen</p>
              <Select value={rejectReason} onValueChange={setRejectReason}>
                <SelectTrigger><SelectValue placeholder="Ablehnungsgrund wählen *" /></SelectTrigger>
                <SelectContent>
                  {REJECTION_REASONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Textarea placeholder="Interne Notiz (optional)" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} rows={2} />
              <Textarea placeholder="Nachricht an Bewerber (optional)" value={rejectMsg} onChange={(e) => setRejectMsg(e.target.value)} rows={2} />
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={!rejectReason || rejectMutation.isPending}
                  onClick={() => rejectMutation.mutate({ id, data: { reason: rejectReason as RejectPartnerInputReason, note: rejectNote || undefined, externalMessage: rejectMsg || undefined } })}>
                  Ablehnen bestätigen
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>Abbrechen</Button>
              </div>
            </div>
          )}

          {panel === "needs_info" && (
            <div className="border border-border rounded-lg p-4 space-y-3 bg-muted/30">
              <p className="text-sm font-medium">Nachbesserung anfordern</p>
              <div className="space-y-1.5">
                {NEEDS_INFO_REASONS.map((r) => (
                  <label key={r.value} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={needsReasons.includes(r.value)}
                      onChange={() => setNeedsReasons((prev) => prev.includes(r.value) ? prev.filter((x) => x !== r.value) : [...prev, r.value])}
                      className="rounded border-gray-300" />
                    {r.label}
                  </label>
                ))}
              </div>
              <Textarea placeholder="Interne Notiz (optional)" value={needsNote} onChange={(e) => setNeedsNote(e.target.value)} rows={2} />
              <Textarea placeholder="Nachricht an Bewerber (optional)" value={needsMsg} onChange={(e) => setNeedsMsg(e.target.value)} rows={2} />
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={needsReasons.length === 0 || needsInfoMutation.isPending}
                  onClick={() => needsInfoMutation.mutate({ id, data: { reasons: needsReasons as RequestPartnerInfoInputReasonsItem[], note: needsNote || undefined, externalMessage: needsMsg || undefined } })}>
                  Anforderung senden
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>Abbrechen</Button>
              </div>
            </div>
          )}

          {panel === "note" && (
            <div className="border border-border rounded-lg p-4 space-y-3 bg-muted/30">
              <p className="text-sm font-medium">Interne Notiz hinzufügen</p>
              <Textarea placeholder="Notiz …" value={noteBody} onChange={(e) => setNoteBody(e.target.value)} rows={3} />
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={!noteBody.trim() || noteMutation.isPending}
                  onClick={() => noteMutation.mutate({ id, data: { body: noteBody.trim() } })}>
                  Speichern
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>Abbrechen</Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Publish to Connect */}
      {detail.status === "approved" && (
        <div className="pt-4 border-t border-border">
          <p className="text-xs text-muted-foreground mb-2 uppercase tracking-wide">Connect-Tab</p>
          {published ? (
            <Badge className="bg-black text-white border-0">✓ In Connect veröffentlicht</Badge>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Publiziert diesen Partner sofort im Connect-Tab der App (für alle Nutzer sichtbar).
              </p>
              <Button size="sm" className="bg-black text-white hover:bg-gray-800" disabled={publishMutation.isPending}
                onClick={() => {
                  const pillar = derivePillar(detail.supportedPillars ?? [], detail.partnerType);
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
                }}>
                {publishMutation.isPending ? "Wird veröffentlicht …" : "In Connect veröffentlichen"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ApplicationsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const params: ListPartnerApplicationsParams = {};
  if (statusFilter !== "all") params.status = statusFilter as ListPartnerApplicationsParams["status"];
  if (search.trim()) params.q = search.trim();

  const { data, isLoading, error } = useListPartnerApplications(params, {
    query: { queryKey: getListPartnerApplicationsQueryKey(params), staleTime: 30_000 },
  });
  const applications = (data as PartnerApplicationSummary[] | undefined) ?? [];

  return (
    <div className="p-6 h-full">
      <div className="flex items-start gap-6 h-full">
        {/* List */}
        <div className={`${selectedId ? "hidden md:flex md:flex-col" : "flex flex-col"} flex-1 min-w-0 space-y-4`}>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h1 className="text-xl font-semibold">Partner-Bewerbungen</h1>
              <p className="text-sm text-muted-foreground mt-0.5">{applications.length} Einträge</p>
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Alle</SelectItem>
                <SelectItem value="pending_review">In Prüfung</SelectItem>
                <SelectItem value="needs_more_info">Nachbesserung</SelectItem>
                <SelectItem value="approved">Genehmigt</SelectItem>
                <SelectItem value="rejected">Abgelehnt</SelectItem>
                <SelectItem value="draft">Entwurf</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Input
            placeholder="Suchen …"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-sm"
          />

          {isLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : error ? (
            <p className="text-sm text-muted-foreground">Fehler beim Laden.</p>
          ) : (
            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Unternehmen</TableHead>
                    <TableHead>Typ</TableHead>
                    <TableHead>Stadt</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Eingereicht</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {applications.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground text-sm">
                        Keine Bewerbungen.
                      </TableCell>
                    </TableRow>
                  ) : (
                    applications.map((a) => (
                      <TableRow
                        key={a.id}
                        className={`cursor-pointer transition-colors hover:bg-muted/50 ${selectedId === a.id ? "bg-muted" : ""}`}
                        onClick={() => setSelectedId(selectedId === a.id ? null : a.id)}
                      >
                        <TableCell className="font-medium">{a.companyName}</TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {PARTNER_TYPE_LABEL[a.partnerType] ?? a.partnerType}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">{a.city}</TableCell>
                        <TableCell>{statusBadge(a.status)}</TableCell>
                        <TableCell className="text-muted-foreground text-sm">{fmtDate(a.submittedAt)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* Detail panel */}
        {selectedId && (
          <div className="w-full md:w-[420px] shrink-0 border-l border-border pl-6 overflow-y-auto max-h-[calc(100vh-120px)]">
            <DetailPanel id={selectedId} onClose={() => setSelectedId(null)} />
          </div>
        )}
      </div>
    </div>
  );
}
