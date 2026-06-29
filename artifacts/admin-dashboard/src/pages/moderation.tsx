import { useState } from "react";
import {
  useListContentReports,
  useResolveContentReport,
  getListContentReportsQueryKey,
} from "@workspace/api-client-react";
import type { ContentReport, ListContentReportsParams, ResolveContentReportRequestAction } from "@workspace/api-client-react";
import { ResolveContentReportRequestAction as ActionEnum } from "@workspace/api-client-react";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const STATUS_LABEL: Record<string, string> = {
  open: "Offen",
  resolved: "Gelöst",
  dismissed: "Abgewiesen",
};

const TARGET_TYPE_LABEL: Record<string, string> = {
  post: "Beitrag",
  comment: "Kommentar",
  challenge: "Challenge",
  partner: "Partner",
  user: "Nutzer",
};

type StatusFilter = "open" | "resolved" | "dismissed" | "all";

export default function ModerationPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const qc = useQueryClient();
  const { toast } = useToast();

  const params: ListContentReportsParams = {};
  if (statusFilter !== "all") {
    params.status = statusFilter as ListContentReportsParams["status"];
  }

  const { data, isLoading, error } = useListContentReports(params, {
    query: { queryKey: getListContentReportsQueryKey(params), staleTime: 30_000 },
  });

  const resolveMutation = useResolveContentReport({
    mutation: {
      onSuccess: () => {
        toast({ title: "Meldung bearbeitet." });
        void qc.invalidateQueries();
      },
      onError: () => toast({ title: "Fehler." }),
    },
  });

  const reports = (data as ContentReport[] | undefined) ?? [];

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold">Moderation</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Gemeldete Inhalte prüfen und bearbeiten</p>
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Offen</SelectItem>
            <SelectItem value="resolved">Gelöst</SelectItem>
            <SelectItem value="dismissed">Abgewiesen</SelectItem>
            <SelectItem value="all">Alle</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : error ? (
        <p className="text-sm text-muted-foreground">Fehler beim Laden.</p>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Typ</TableHead>
                <TableHead>Grund</TableHead>
                <TableHead>Inhalt-ID</TableHead>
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
                reports.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium text-sm">
                      {TARGET_TYPE_LABEL[r.targetType] ?? r.targetType}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{r.reason}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground truncate max-w-[100px]">
                      {r.targetId}
                    </TableCell>
                    <TableCell>
                      {r.status === "open" ? (
                        <Badge variant="outline">Offen</Badge>
                      ) : r.status === "resolved" ? (
                        <Badge className="bg-black text-white border-0">Gelöst</Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">Abgewiesen</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{fmtDate(r.createdAt)}</TableCell>
                    <TableCell>
                      {r.status === "open" && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={resolveMutation.isPending}
                            onClick={() =>
                              resolveMutation.mutate({
                                id: r.id,
                                data: { action: ActionEnum.resolved as ResolveContentReportRequestAction },
                              })
                            }
                          >
                            Lösen
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={resolveMutation.isPending}
                            onClick={() =>
                              resolveMutation.mutate({
                                id: r.id,
                                data: { action: ActionEnum.dismissed as ResolveContentReportRequestAction },
                              })
                            }
                          >
                            Abweisen
                          </Button>
                        </div>
                      )}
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
