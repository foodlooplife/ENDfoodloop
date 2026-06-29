import { useState } from "react";
import {
  useListPrivacyRequests,
  useUpdatePrivacyRequest,
  getListPrivacyRequestsQueryKey,
} from "@workspace/api-client-react";
import type { PrivacyRequest, ListPrivacyRequestsParams, UpdatePrivacyRequestRequestStatus } from "@workspace/api-client-react";
import { UpdatePrivacyRequestRequestStatus as StatusEnum } from "@workspace/api-client-react";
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
  in_progress: "In Bearbeitung",
  completed: "Abgeschlossen",
};

const TYPE_LABEL: Record<string, string> = {
  access: "Auskunft",
  deletion: "Löschung",
  portability: "Portabilität",
  rectification: "Berichtigung",
  objection: "Widerspruch",
};

type StatusFilter = "open" | "in_progress" | "completed" | "all";

export default function PrivacyPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const qc = useQueryClient();
  const { toast } = useToast();

  const params: ListPrivacyRequestsParams = {};
  if (statusFilter !== "all") {
    params.status = statusFilter as ListPrivacyRequestsParams["status"];
  }

  const { data, isLoading, error } = useListPrivacyRequests(params, {
    query: { queryKey: getListPrivacyRequestsQueryKey(params), staleTime: 30_000 },
  });

  const updateMutation = useUpdatePrivacyRequest({
    mutation: {
      onSuccess: () => {
        toast({ title: "Status aktualisiert." });
        void qc.invalidateQueries();
      },
      onError: () => toast({ title: "Fehler." }),
    },
  });

  const requests = (data as PrivacyRequest[] | undefined) ?? [];

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold">Datenschutz-Anfragen</h1>
          <p className="text-sm text-muted-foreground mt-0.5">DSGVO-Betroffenenrechte bearbeiten</p>
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Offen</SelectItem>
            <SelectItem value="in_progress">In Bearbeitung</SelectItem>
            <SelectItem value="completed">Abgeschlossen</SelectItem>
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
                <TableHead>Status</TableHead>
                <TableHead>E-Mail</TableHead>
                <TableHead>Eingereicht</TableHead>
                <TableHead>Frist</TableHead>
                <TableHead>Aktion</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground text-sm">
                    Keine Anfragen.
                  </TableCell>
                </TableRow>
              ) : (
                requests.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium text-sm">
                      {TYPE_LABEL[r.type] ?? r.type}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={r.status === "completed" ? "bg-black text-white border-0" : ""}
                      >
                        {STATUS_LABEL[r.status] ?? r.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {r.subjectEmail ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{fmtDate(r.createdAt)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{fmtDate(r.dueAt)}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        {r.status === "open" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={updateMutation.isPending}
                            onClick={() =>
                              updateMutation.mutate({
                                id: r.id,
                                data: { status: StatusEnum.in_progress as UpdatePrivacyRequestRequestStatus },
                              })
                            }
                          >
                            Bearbeiten
                          </Button>
                        )}
                        {r.status === "in_progress" && (
                          <Button
                            size="sm"
                            className="bg-black text-white hover:bg-gray-800"
                            disabled={updateMutation.isPending}
                            onClick={() =>
                              updateMutation.mutate({
                                id: r.id,
                                data: { status: StatusEnum.completed as UpdatePrivacyRequestRequestStatus },
                              })
                            }
                          >
                            Abschließen
                          </Button>
                        )}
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
