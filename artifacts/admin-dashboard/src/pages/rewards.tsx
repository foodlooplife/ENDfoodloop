import { useState } from "react";
import {
  useListRewardTriggers,
  useTriggerReward,
  getListRewardTriggersQueryKey,
} from "@workspace/api-client-react";
import type { RewardTrigger, TriggerRewardRequestAudience } from "@workspace/api-client-react";
import { TriggerRewardRequestAudience as AudienceEnum } from "@workspace/api-client-react";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const AUDIENCE_OPTIONS: { value: TriggerRewardRequestAudience; label: string }[] = [
  { value: AudienceEnum.all, label: "Alle Nutzer" },
  { value: AudienceEnum.new_users, label: "Neue Nutzer" },
  { value: AudienceEnum.at_risk, label: "Abwanderungsgefährdet" },
  { value: AudienceEnum.partner_bookers, label: "Partner-Bucher" },
];

export default function RewardsPage() {
  const { data, isLoading, error } = useListRewardTriggers({
    query: { queryKey: getListRewardTriggersQueryKey(), staleTime: 30_000 },
  });
  const qc = useQueryClient();
  const { toast } = useToast();

  const [ruleId, setRuleId] = useState("");
  const [audience, setAudience] = useState<TriggerRewardRequestAudience>(AudienceEnum.all);
  const [note, setNote] = useState("");

  const triggerMutation = useTriggerReward({
    mutation: {
      onSuccess: () => {
        toast({ title: "Reward-Kampagne gestartet." });
        setRuleId("");
        setNote("");
        void qc.invalidateQueries();
      },
      onError: () => toast({ title: "Fehler beim Auslösen." }),
    },
  });

  const triggers = (data as RewardTrigger[] | undefined) ?? [];

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Rewards</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Reward-Kampagnen manuell auslösen</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Neue Kampagne auslösen</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              placeholder="Rule-ID (z. B. streak_7)"
              value={ruleId}
              onChange={(e) => setRuleId(e.target.value)}
            />
            <Select
              value={audience}
              onValueChange={(v) => setAudience(v as TriggerRewardRequestAudience)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUDIENCE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder="Interne Notiz (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <Button
            size="sm"
            className="bg-black text-white hover:bg-gray-800"
            disabled={!ruleId.trim() || triggerMutation.isPending}
            onClick={() =>
              triggerMutation.mutate({
                data: {
                  ruleId: ruleId.trim(),
                  audience,
                  note: note.trim() || undefined,
                },
              })
            }
          >
            {triggerMutation.isPending ? "Wird gestartet …" : "Kampagne starten"}
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold">Verlauf</h2>
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : error ? (
          <p className="text-sm text-muted-foreground">Fehler beim Laden.</p>
        ) : (
          <div className="rounded-lg border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Rule-ID</TableHead>
                  <TableHead>Zielgruppe</TableHead>
                  <TableHead>Punkte</TableHead>
                  <TableHead>Notiz</TableHead>
                  <TableHead>Datum</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {triggers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground text-sm">
                      Noch keine Kampagnen.
                    </TableCell>
                  </TableRow>
                ) : (
                  triggers.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-mono text-sm">{t.ruleId}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {AUDIENCE_OPTIONS.find((o) => o.value === t.audience)?.label ?? t.audience}
                      </TableCell>
                      <TableCell className="text-sm">{t.points}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{t.note ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{fmtDate(t.createdAt)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
