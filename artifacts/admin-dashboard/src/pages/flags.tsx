import { useListFeatureFlags, useSetFeatureFlag, getListFeatureFlagsQueryKey } from "@workspace/api-client-react";
import type { FeatureFlag } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";

const NUMERIC_FLAGS = new Set(["cost_spike_threshold"]);

function FlagRow({ flag }: { flag: FeatureFlag }) {
  const setFlag = useSetFeatureFlag();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [draftValue, setDraftValue] = useState(flag.value ?? "");
  const isNumeric = NUMERIC_FLAGS.has(flag.key);

  function save(opts: { enabled?: boolean; value?: string | null }) {
    setFlag.mutate(
      {
        key: flag.key,
        data: {
          enabled: opts.enabled ?? flag.enabled,
          ...(opts.value !== undefined ? { value: opts.value } : flag.value !== undefined ? { value: flag.value } : {}),
        },
      },
      {
        onSuccess: () => {
          toast({ title: `${flag.key} gespeichert` });
          void qc.invalidateQueries();
        },
        onError: () => toast({ title: "Fehler beim Speichern." }),
      },
    );
  }

  return (
    <Card key={flag.key}>
      <CardContent className="p-4 flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-sm font-mono">{flag.key}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {flag.label}
            {flag.description ? ` — ${flag.description}` : ""}
          </p>
          {isNumeric && (
            <div className="mt-3 flex items-center gap-2">
              <Input
                type="number"
                min="0.1"
                step="0.1"
                className="h-8 w-28 text-sm"
                value={draftValue}
                onChange={(e) => setDraftValue(e.target.value)}
                disabled={setFlag.isPending}
              />
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={setFlag.isPending || draftValue === (flag.value ?? "")}
                onClick={() => save({ value: draftValue || null })}
              >
                Speichern
              </Button>
            </div>
          )}
        </div>
        <Switch
          checked={flag.enabled}
          disabled={setFlag.isPending}
          onCheckedChange={(val) => save({ enabled: val })}
        />
      </CardContent>
    </Card>
  );
}

export default function FlagsPage() {
  const { data, isLoading, error } = useListFeatureFlags({
    query: { queryKey: getListFeatureFlagsQueryKey(), staleTime: 30_000 },
  });

  const flags = (data as FeatureFlag[] | undefined) ?? [];

  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Feature-Flags</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Features live ein- und ausschalten</p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : error ? (
        <p className="text-sm text-muted-foreground">Fehler beim Laden.</p>
      ) : flags.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8">Keine Feature-Flags konfiguriert.</p>
      ) : (
        <div className="space-y-2">
          {flags.map((flag) => (
            <FlagRow key={flag.key} flag={flag} />
          ))}
        </div>
      )}
    </div>
  );
}
