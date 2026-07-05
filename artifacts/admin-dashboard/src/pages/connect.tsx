import { useState } from "react";
import {
  useListConnectVerificationApplications,
  useReviewConnectVerificationApplication,
  useSetConnectUserVerification,
  useSetConnectUserPublicPosting,
  useListConnectReports,
  useResolveConnectReport,
  useListUsers,
  getListConnectVerificationApplicationsQueryKey,
  getListConnectReportsQueryKey,
  getListUsersQueryKey,
  ReviewConnectVerificationApplicationInputDecision,
  ResolveConnectReportBodyAction,
  ConnectVerificationApplicationItemStatus,
} from "@workspace/api-client-react";
import type {
  ConnectVerificationApplicationItem,
  ConnectReportItem,
  ReviewConnectVerificationApplicationInputDecision as ReviewDecision,
  ResolveConnectReportBodyAction as ReportAction,
  ListConnectVerificationApplicationsParams,
  ListConnectReportsParams,
  User,
} from "@workspace/api-client-react";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Loader2, X, BadgeCheck, Globe, ExternalLink } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

function ConfirmActionButton({
  title,
  description,
  confirmLabel = "Bestätigen",
  disabled,
  variant = "outline",
  onConfirm,
  children,
}: {
  title: string;
  description: string;
  confirmLabel?: string;
  disabled?: boolean;
  variant?: "outline" | "ghost";
  onConfirm: () => void;
  children: React.ReactNode;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant={variant} disabled={disabled}>
          {children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Abbrechen</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const DESTRUCTIVE_REPORT_ACTIONS = new Set<ReportAction>([
  ResolveConnectReportBodyAction.suspend_account,
  ResolveConnectReportBodyAction.restrict_public_posting,
  ResolveConnectReportBodyAction.remove_verification,
]);

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function reportedAuthorIdentity(report: {
  postAuthorName?: string | null;
  postAuthorUsername?: string | null;
  postAuthorId?: string | null;
}): string | null {
  if (report.postAuthorName) {
    return report.postAuthorUsername
      ? `${report.postAuthorName} (@${report.postAuthorUsername})`
      : report.postAuthorName;
  }
  if (report.postAuthorUsername) return `@${report.postAuthorUsername}`;
  return report.postAuthorId ?? null;
}

const APP_STATUS_LABEL: Record<string, string> = {
  draft: "Entwurf",
  submitted: "Eingereicht",
  under_review: "In Prüfung",
  approved: "Genehmigt",
  rejected: "Abgelehnt",
  needs_more_info: "Nachbesserung",
};

function appStatusBadge(status: string) {
  const label = APP_STATUS_LABEL[status] ?? status;
  return (
    <Badge
      variant="outline"
      className={
        status === "approved"
          ? "bg-black text-white border-black"
          : status === "submitted" || status === "under_review"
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

const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  creator: "Creator",
  coach: "Coach",
  clinician: "Klinik / Fachkraft",
  brand: "Marke",
  other: "Sonstige",
};

const REVIEW_ACTIONS: { value: ReviewDecision; label: string }[] = [
  { value: ReviewConnectVerificationApplicationInputDecision.approved, label: "Genehmigen" },
  { value: ReviewConnectVerificationApplicationInputDecision.needs_more_info, label: "Nachbesserung" },
  { value: ReviewConnectVerificationApplicationInputDecision.rejected, label: "Ablehnen" },
  { value: ReviewConnectVerificationApplicationInputDecision.under_review, label: "In Prüfung" },
];

// ── Applications ────────────────────────────────────────────────────────────

function ApplicationDetail({ id, apps, onClose }: {
  id: string;
  apps: ConnectVerificationApplicationItem[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const app = apps.find((a) => a.id === id);

  const [decision, setDecision] = useState<ReviewDecision | "">("");
  const [note, setNote] = useState("");

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: getListConnectVerificationApplicationsQueryKey() });
    void qc.invalidateQueries({ queryKey: getListUsersQueryKey() });
  };

  const reviewMutation = useReviewConnectVerificationApplication({
    mutation: {
      onSuccess: () => { toast({ title: "Entscheidung gespeichert." }); setDecision(""); setNote(""); invalidate(); },
      onError: () => toast({ title: "Fehler bei der Prüfung." }),
    },
  });
  const verifyMutation = useSetConnectUserVerification({
    mutation: {
      onSuccess: (r) => { toast({ title: r.isVerified ? "Verifizierung erteilt." : "Verifizierung entzogen." }); invalidate(); },
      onError: () => toast({ title: "Fehler." }),
    },
  });
  const postingMutation = useSetConnectUserPublicPosting({
    mutation: {
      onSuccess: (r) => { toast({ title: r.publicPostingEnabled ? "Öffentliches Posten aktiviert." : "Öffentliches Posten deaktiviert." }); invalidate(); },
      onError: () => toast({ title: "Fehler." }),
    },
  });

  if (!app) return <p className="text-sm text-muted-foreground py-8 text-center">Nicht gefunden.</p>;

  const busy = reviewMutation.isPending || verifyMutation.isPending || postingMutation.isPending;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold break-all">{app.displayName || "Creator-Bewerbung"}</h3>
          {app.username && <p className="text-sm text-muted-foreground break-all">@{app.username}</p>}
          <p className="text-xs text-muted-foreground font-mono break-all">{app.userId}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {appStatusBadge(app.status)}
          <button onClick={onClose} className="rounded-md p-1 hover:bg-muted transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Badge variant="outline" className="border-border">
          {ACCOUNT_TYPE_LABEL[app.accountType] ?? app.accountType}
        </Badge>
        <Badge
          variant="outline"
          className={app.healthDisclosureConsent ? "bg-black text-white border-black" : "text-muted-foreground border-border"}
        >
          {app.healthDisclosureConsent ? "Gesundheits-Einwilligung erteilt" : "Keine Gesundheits-Einwilligung"}
        </Badge>
      </div>

      <div>
        <p className="text-xs text-muted-foreground mb-1">Begründung</p>
        <p className="text-sm bg-muted/40 rounded-lg p-3 border border-border whitespace-pre-wrap">
          {app.reason || "—"}
        </p>
      </div>

      {app.topics.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-1.5">Themen</p>
          <div className="flex flex-wrap gap-1.5">
            {app.topics.map((t) => (
              <Badge key={t} variant="outline" className="border-border text-muted-foreground font-normal">{t}</Badge>
            ))}
          </div>
        </div>
      )}

      {app.links.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-1.5">Nachweise / Links ({app.links.length})</p>
          <div className="space-y-1.5">
            {app.links.map((url) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 text-sm underline text-foreground break-all"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                {url}
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 text-sm">
        {([
          ["Eingereicht", fmtDate(app.submittedAt ?? app.createdAt)],
          ["Geprüft am", fmtDate(app.reviewedAt)],
        ] as [string, string][]).map(([label, value]) => (
          <div key={label} className="space-y-0.5">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="font-medium">{value}</p>
          </div>
        ))}
      </div>

      {(app.reviewNote || app.reviewedByUserId) && (
        <div className="bg-muted/40 border border-border rounded-lg p-3 space-y-1">
          <p className="text-xs text-muted-foreground">Prüfvermerk</p>
          {app.reviewNote && <p className="text-sm whitespace-pre-wrap">{app.reviewNote}</p>}
          {app.reviewedByUserId && (
            <p className="text-xs text-muted-foreground break-all">
              Prüfer: {app.reviewerName ?? app.reviewedByUserId}
            </p>
          )}
        </div>
      )}

      {/* Review action */}
      <div className="pt-3 border-t border-border space-y-3">
        <p className="text-sm font-medium">Bewerbung prüfen</p>
        <Select value={decision} onValueChange={(v) => setDecision(v as ReviewDecision)}>
          <SelectTrigger><SelectValue placeholder="Entscheidung wählen …" /></SelectTrigger>
          <SelectContent>
            {REVIEW_ACTIONS.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Textarea placeholder="Prüfvermerk (optional) …" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <Button
          size="sm"
          className="bg-black text-white hover:bg-gray-800"
          disabled={!decision || busy}
          onClick={() => decision && reviewMutation.mutate({ id, data: { decision, note: note.trim() || undefined } })}
        >
          Entscheidung speichern
        </Button>
        <p className="text-xs text-muted-foreground">
          Genehmigen erteilt automatisch die Verifizierung. Öffentliches Posten muss separat freigegeben werden — beide Rechte
          zusammen erlauben öffentliche Beiträge.
        </p>
      </div>

      {/* Direct rights */}
      <div className="pt-3 border-t border-border space-y-2">
        <p className="text-xs text-muted-foreground uppercase tracking-wide">Direkte Rechte</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy}
            onClick={() => verifyMutation.mutate({ userId: app.userId, data: { isVerified: true } })}>
            <BadgeCheck className="h-4 w-4 mr-1" /> Verifizieren
          </Button>
          <ConfirmActionButton
            variant="ghost"
            disabled={busy}
            title="Verifizierung entziehen?"
            description={`${app.displayName || (app.username ? `@${app.username}` : app.userId)} verliert damit den Verifiziert-Status und alle daran gebundenen Rechte.`}
            confirmLabel="Verifizierung entziehen"
            onConfirm={() => verifyMutation.mutate({ userId: app.userId, data: { isVerified: false } })}
          >
            Verifizierung entziehen
          </ConfirmActionButton>
          <Button size="sm" variant="outline" disabled={busy}
            onClick={() => postingMutation.mutate({ userId: app.userId, data: { publicPostingEnabled: true } })}>
            <Globe className="h-4 w-4 mr-1" /> Öffentl. Posten an
          </Button>
          <ConfirmActionButton
            variant="ghost"
            disabled={busy}
            title="Öffentliches Posten deaktivieren?"
            description={`${app.displayName || (app.username ? `@${app.username}` : app.userId)} kann danach keine öffentlichen Beiträge mehr veröffentlichen.`}
            confirmLabel="Posten deaktivieren"
            onConfirm={() => postingMutation.mutate({ userId: app.userId, data: { publicPostingEnabled: false } })}
          >
            Öffentl. Posten aus
          </ConfirmActionButton>
        </div>
      </div>
    </div>
  );
}

function ApplicationsTab() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const params: ListConnectVerificationApplicationsParams = {};
  if (statusFilter !== "all") {
    params.status = statusFilter as ListConnectVerificationApplicationsParams["status"];
  }

  const { data, isLoading, error } = useListConnectVerificationApplications(params, {
    query: { queryKey: getListConnectVerificationApplicationsQueryKey(params), staleTime: 30_000 },
  });
  const apps = (data as ConnectVerificationApplicationItem[] | undefined) ?? [];

  return (
    <div className="flex items-start gap-6">
      <div className={`${selectedId ? "hidden lg:flex lg:flex-col" : "flex flex-col"} flex-1 min-w-0 space-y-4`}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <p className="text-sm text-muted-foreground">{apps.length} Bewerbungen</p>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setSelectedId(null); }}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle</SelectItem>
              {Object.values(ConnectVerificationApplicationItemStatus).map((s) => (
                <SelectItem key={s} value={s}>{APP_STATUS_LABEL[s] ?? s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : error ? (
          <p className="text-sm text-muted-foreground">Fehler beim Laden.</p>
        ) : (
          <div className="rounded-lg border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Creator</TableHead>
                  <TableHead>Typ</TableHead>
                  <TableHead>Begründung</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Eingereicht</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {apps.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground text-sm">
                      Keine Bewerbungen.
                    </TableCell>
                  </TableRow>
                ) : (
                  apps.map((a) => (
                    <TableRow
                      key={a.id}
                      className={`cursor-pointer transition-colors hover:bg-muted/50 ${selectedId === a.id ? "bg-muted" : ""}`}
                      onClick={() => setSelectedId(selectedId === a.id ? null : a.id)}
                    >
                      <TableCell className="font-medium max-w-[160px] truncate">
                        {a.displayName || (a.username ? `@${a.username}` : <span className="font-mono text-xs text-muted-foreground">{a.userId}</span>)}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">{ACCOUNT_TYPE_LABEL[a.accountType] ?? a.accountType}</TableCell>
                      <TableCell className="text-muted-foreground text-sm max-w-[220px] truncate">{a.reason || "—"}</TableCell>
                      <TableCell>{appStatusBadge(a.status)}</TableCell>
                      <TableCell className="text-muted-foreground text-sm">{fmtDate(a.submittedAt ?? a.createdAt)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {selectedId && (
        <div className="w-full lg:w-[420px] shrink-0 border-l border-border pl-6 overflow-y-auto max-h-[calc(100vh-220px)]">
          <ApplicationDetail id={selectedId} apps={apps} onClose={() => setSelectedId(null)} />
        </div>
      )}
    </div>
  );
}

// ── Reports / Moderation ────────────────────────────────────────────────────

const REPORT_ACTIONS: { value: ReportAction; label: string }[] = [
  { value: ResolveConnectReportBodyAction.remove_content, label: "Inhalt entfernen" },
  { value: ResolveConnectReportBodyAction.suspend_account, label: "Account sperren" },
  { value: ResolveConnectReportBodyAction.restrict_public_posting, label: "Öffentl. Posten einschränken" },
  { value: ResolveConnectReportBodyAction.remove_verification, label: "Verifizierung entziehen" },
  { value: ResolveConnectReportBodyAction.dismiss, label: "Abweisen" },
];

const REPORT_ACTION_LABEL: Record<string, string> = Object.fromEntries(
  REPORT_ACTIONS.map((a) => [a.value, a.label]),
);

function ReportActionRow({ report, onDone }: { report: ConnectReportItem; onDone: () => void }) {
  const { toast } = useToast();
  const [action, setAction] = useState<ReportAction | "">("");
  const [note, setNote] = useState("");
  const authorIdentity = reportedAuthorIdentity(report);

  const resolveMutation = useResolveConnectReport({
    mutation: {
      onSuccess: () => { toast({ title: "Meldung bearbeitet." }); setAction(""); setNote(""); onDone(); },
      onError: () => toast({ title: "Fehler." }),
    },
  });

  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-center">
      <Select value={action} onValueChange={(v) => setAction(v as ReportAction)}>
        <SelectTrigger className="w-full md:w-56"><SelectValue placeholder="Aktion wählen …" /></SelectTrigger>
        <SelectContent>
          {REPORT_ACTIONS.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Input placeholder="Notiz (optional)" value={note} onChange={(e) => setNote(e.target.value)} className="md:max-w-[220px]" />
      {action && DESTRUCTIVE_REPORT_ACTIONS.has(action) ? (
        <ConfirmActionButton
          variant="outline"
          disabled={resolveMutation.isPending}
          title={`${REPORT_ACTION_LABEL[action]}?`}
          description={`Diese Aktion betrifft ${
            authorIdentity ? `den Account ${authorIdentity}` : "den gemeldeten Account"
          } und ist nicht ohne Weiteres rückgängig zu machen.`}
          confirmLabel={REPORT_ACTION_LABEL[action]}
          onConfirm={() => resolveMutation.mutate({ id: report.id, data: { action, note: note.trim() || undefined } })}
        >
          Ausführen
        </ConfirmActionButton>
      ) : (
        <Button
          size="sm"
          variant="outline"
          disabled={!action || resolveMutation.isPending}
          onClick={() => action && resolveMutation.mutate({ id: report.id, data: { action, note: note.trim() || undefined } })}
        >
          Ausführen
        </Button>
      )}
    </div>
  );
}

function ReportsTab() {
  const [openOnly, setOpenOnly] = useState(true);
  const qc = useQueryClient();

  const params: ListConnectReportsParams = { resolved: openOnly ? false : undefined };
  const { data, isLoading, error } = useListConnectReports(params, {
    query: { queryKey: getListConnectReportsQueryKey(params), staleTime: 30_000 },
  });
  const reports = (data as ConnectReportItem[] | undefined) ?? [];

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: getListConnectReportsQueryKey() });
    void qc.invalidateQueries({ queryKey: getListUsersQueryKey() });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-sm text-muted-foreground">{reports.length} Meldungen</p>
        <Select value={openOnly ? "open" : "all"} onValueChange={(v) => setOpenOnly(v === "open")}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Offen</SelectItem>
            <SelectItem value="all">Alle</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : error ? (
        <p className="text-sm text-muted-foreground">Fehler beim Laden.</p>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Grund</TableHead>
                <TableHead>Gemeldeter Beitrag</TableHead>
                <TableHead>Autor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Gemeldet</TableHead>
                <TableHead>Aktion</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground text-sm">
                    Keine Meldungen.
                  </TableCell>
                </TableRow>
              ) : (
                reports.map((r) => {
                  const isOpen = r.reviewedAt === null;
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium text-sm">{r.reason}</TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[220px]">
                        {r.postHiddenAt && <Badge variant="outline" className="mr-1 text-muted-foreground">entfernt</Badge>}
                        <span className="align-middle line-clamp-2">{r.postCaption ?? <span className="font-mono text-xs">{r.postId}</span>}</span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground truncate max-w-[140px]">
                        {r.postAuthorName ? (
                          <span title={r.postAuthorId ?? undefined}>
                            {r.postAuthorName}
                            {r.postAuthorUsername ? (
                              <span className="text-muted-foreground/70"> @{r.postAuthorUsername}</span>
                            ) : null}
                          </span>
                        ) : r.postAuthorUsername ? (
                          <span title={r.postAuthorId ?? undefined}>@{r.postAuthorUsername}</span>
                        ) : (
                          <span className="font-mono text-xs">{r.postAuthorId ?? "—"}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {isOpen ? (
                          <Badge variant="outline">Offen</Badge>
                        ) : (
                          <Badge className="bg-black text-white border-0">
                            {r.resolutionAction ? REPORT_ACTION_LABEL[r.resolutionAction] ?? r.resolutionAction : "Erledigt"}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{fmtDate(r.createdAt)}</TableCell>
                      <TableCell>
                        {isOpen ? (
                          <ReportActionRow report={r} onDone={invalidate} />
                        ) : (
                          <span className="text-xs text-muted-foreground">{fmtDate(r.reviewedAt)}</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

// ── Verified accounts ───────────────────────────────────────────────────────

function VerifiedTab() {
  const [search, setSearch] = useState("");
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading, error } = useListUsers({
    query: { queryKey: getListUsersQueryKey(), staleTime: 30_000 },
  });
  const users = (data as User[] | undefined) ?? [];

  const invalidate = () => { void qc.invalidateQueries({ queryKey: getListUsersQueryKey() }); };

  const verifyMutation = useSetConnectUserVerification({
    mutation: {
      onSuccess: () => { toast({ title: "Verifizierung entzogen." }); invalidate(); },
      onError: () => toast({ title: "Fehler." }),
    },
  });
  const postingMutation = useSetConnectUserPublicPosting({
    mutation: {
      onSuccess: (r) => { toast({ title: r.publicPostingEnabled ? "Öffentliches Posten aktiviert." : "Öffentliches Posten deaktiviert." }); invalidate(); },
      onError: () => toast({ title: "Fehler." }),
    },
  });

  const verified = users.filter((u) => u.isVerified);
  const filtered = verified.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.email?.toLowerCase().includes(q) ||
      u.name?.toLowerCase().includes(q) ||
      u.username?.toLowerCase().includes(q) ||
      u.id?.toLowerCase().includes(q)
    );
  });

  const busy = verifyMutation.isPending || postingMutation.isPending;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-sm text-muted-foreground">{verified.length} verifizierte Creator</p>
      </div>

      <Input placeholder="Suchen nach Name, E-Mail oder @username …" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : error ? (
        <p className="text-sm text-muted-foreground">Fehler beim Laden.</p>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Name</TableHead>
                <TableHead>@username</TableHead>
                <TableHead>Öffentl. Posten</TableHead>
                <TableHead className="text-right">Aktionen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-muted-foreground text-sm">
                    Keine verifizierten Creator.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-1.5">
                        <BadgeCheck className="h-4 w-4 shrink-0" />
                        {u.name ?? u.email ?? "—"}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">{u.username ? `@${u.username}` : "—"}</TableCell>
                    <TableCell>
                      {u.publicPostingEnabled ? (
                        <Badge className="bg-black text-white border-0">Aktiv</Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">Aus</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        {u.publicPostingEnabled ? (
                          <ConfirmActionButton
                            variant="ghost"
                            disabled={busy}
                            title="Öffentliches Posten deaktivieren?"
                            description={`${u.name ?? u.email ?? (u.username ? `@${u.username}` : u.id)} kann danach keine öffentlichen Beiträge mehr veröffentlichen.`}
                            confirmLabel="Posten deaktivieren"
                            onConfirm={() => postingMutation.mutate({ userId: u.id, data: { publicPostingEnabled: false } })}
                          >
                            Posten aus
                          </ConfirmActionButton>
                        ) : (
                          <Button size="sm" variant="outline" disabled={busy}
                            onClick={() => postingMutation.mutate({ userId: u.id, data: { publicPostingEnabled: true } })}>
                            Posten an
                          </Button>
                        )}
                        <ConfirmActionButton
                          variant="outline"
                          disabled={busy}
                          title="Verifizierung entziehen?"
                          description={`${u.name ?? u.email ?? (u.username ? `@${u.username}` : u.id)} verliert damit den Verifiziert-Status und alle daran gebundenen Rechte.`}
                          confirmLabel="Verifizierung entziehen"
                          onConfirm={() => verifyMutation.mutate({ userId: u.id, data: { isVerified: false } })}
                        >
                          Verifizierung entziehen
                        </ConfirmActionButton>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

export default function ConnectPage() {
  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Connect</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Creator verifizieren, Inhalte moderieren und öffentliche Rechte verwalten
        </p>
      </div>

      <Tabs defaultValue="applications" className="space-y-4">
        <TabsList>
          <TabsTrigger value="applications">Bewerbungen</TabsTrigger>
          <TabsTrigger value="reports">Moderation</TabsTrigger>
          <TabsTrigger value="verified">Verifiziert</TabsTrigger>
        </TabsList>
        <TabsContent value="applications"><ApplicationsTab /></TabsContent>
        <TabsContent value="reports"><ReportsTab /></TabsContent>
        <TabsContent value="verified"><VerifiedTab /></TabsContent>
      </Tabs>
    </div>
  );
}
