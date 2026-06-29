import { useListFeatureFlags, useSetFeatureFlag, getListFeatureFlagsQueryKey } from "@workspace/api-client-react";
import type { FeatureFlag } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

export default function FlagsPage() {
  const { data, isLoading, error } = useListFeatureFlags({
    query: { queryKey: getListFeatureFlagsQueryKey(), staleTime: 30_000 },
  });
  const setFlag = useSetFeatureFlag();
  const qc = useQueryClient();
  const { toast } = useToast();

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
            <Card key={flag.key}>
              <CardContent className="p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-medium text-sm font-mono">{flag.key}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {flag.label}
                    {flag.description ? ` — ${flag.description}` : ""}
                  </p>
                </div>
                <Switch
                  checked={flag.enabled}
                  disabled={setFlag.isPending}
                  onCheckedChange={(val) => {
                    setFlag.mutate(
                      { key: flag.key, data: { enabled: val } },
                      {
                        onSuccess: () => {
                          toast({ title: `${flag.key} ${val ? "aktiviert" : "deaktiviert"}` });
                          void qc.invalidateQueries();
                        },
                        onError: () => toast({ title: "Fehler beim Speichern." }),
                      },
                    );
                  }}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
