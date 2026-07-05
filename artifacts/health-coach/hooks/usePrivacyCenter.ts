import { useCallback, useMemo } from "react";
import { useAuth } from "@clerk/expo";
import { useQueryClient } from "@tanstack/react-query";
import {
  deletePrivacyAccount,
  exportPrivacyData,
  getListConsentsQueryKey,
  getListPrivacyAuditQueryKey,
  getListPrivacyConnectionsQueryKey,
  useGrantConsent,
  useListConsents,
  useListPrivacyAudit,
  useListPrivacyConnections,
  useRevokeConsent,
  type FhirBundle,
  type PrivacyExport,
} from "@workspace/api-client-react";

import { useFoodLoop } from "@/context/FoodLoopContext";

/**
 * UI-facing, source-agnostic shapes. The Privacy Center renders these whether
 * the data comes from the backend (signed-in, DSGVO-versioned consents) or the
 * offline demo state (AsyncStorage).
 */
export interface PrivacyConsentRow {
  id: string; // server consentType OR demo block letter
  title: string;
  purpose: string;
  enabled: boolean;
  required: boolean;
}

export interface PrivacySourceRow {
  id: string;
  name: string;
  connected: boolean;
  reliability: number;
  lastSync?: string;
}

export interface PrivacyAuditRow {
  id: string;
  event: string;
  date: string;
}

export interface PrivacyCenter {
  source: "server" | "demo";
  loading: boolean;
  consents: PrivacyConsentRow[];
  sources: PrivacySourceRow[];
  audit: PrivacyAuditRow[];
  toggleConsent: (id: string) => void;
  toggleSource: (id: string) => void;
  exportData: () => Promise<PrivacyExport | null>;
  exportFhirData: () => Promise<FhirBundle | null>;
  deleteAccount: () => Promise<void>;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function usePrivacyCenter(): PrivacyCenter {
  const { isSignedIn } = useAuth();
  const qc = useQueryClient();
  const demo = useFoodLoop();

  const enabled = !!isSignedIn;

  const consentsQ = useListConsents({
    query: { enabled, queryKey: getListConsentsQueryKey() },
  });
  const connectionsQ = useListPrivacyConnections({
    query: { enabled, queryKey: getListPrivacyConnectionsQueryKey() },
  });
  const auditQ = useListPrivacyAudit({
    query: { enabled, queryKey: getListPrivacyAuditQueryKey() },
  });

  const grant = useGrantConsent();
  const revoke = useRevokeConsent();

  const invalidate = useCallback(() => {
    void qc.invalidateQueries({ queryKey: getListConsentsQueryKey() });
    void qc.invalidateQueries({ queryKey: getListPrivacyAuditQueryKey() });
    void qc.invalidateQueries({ queryKey: getListPrivacyConnectionsQueryKey() });
  }, [qc]);

  const serverToggleConsent = useCallback(
    (consentType: string) => {
      const block = consentsQ.data?.find((b) => b.consentType === consentType);
      if (!block || block.required) return;
      const body = { data: { consentType } };
      const onDone = { onSuccess: invalidate };
      if (block.status === "granted") {
        revoke.mutate(body, onDone);
      } else {
        grant.mutate(body, onDone);
      }
    },
    [consentsQ.data, grant, revoke, invalidate],
  );

  const exportData = useCallback(async (): Promise<PrivacyExport | null> => {
    if (!enabled) return null;
    // No `format` param is passed here, so the server always returns the
    // default `json` shape (PrivacyExport), never the FHIR bundle variant.
    const data = (await exportPrivacyData()) as PrivacyExport;
    invalidate();
    return data;
  }, [enabled, invalidate]);

  const exportFhirData = useCallback(async (): Promise<FhirBundle | null> => {
    if (!enabled) return null;
    const data = (await exportPrivacyData({ format: "fhir" })) as FhirBundle;
    invalidate();
    return data;
  }, [enabled, invalidate]);

  const deleteAccount = useCallback(async (): Promise<void> => {
    if (!enabled) return;
    await deletePrivacyAccount();
    qc.clear();
  }, [enabled, qc]);

  return useMemo<PrivacyCenter>(() => {
    if (enabled) {
      return {
        source: "server",
        loading:
          consentsQ.isLoading || connectionsQ.isLoading || auditQ.isLoading,
        consents: (consentsQ.data ?? []).map((b) => ({
          id: b.consentType,
          title: b.title,
          purpose: b.purpose,
          enabled: b.status === "granted",
          required: b.required,
        })),
        sources: (connectionsQ.data ?? []).map((s) => ({
          id: s.provider,
          name: s.name,
          connected: s.connected,
          reliability: s.reliability,
          lastSync: s.lastSyncAt ? formatDate(s.lastSyncAt) : undefined,
        })),
        audit: (auditQ.data ?? []).map((a) => ({
          id: a.id,
          event: a.detail ?? a.action,
          date: formatDate(a.createdAt),
        })),
        toggleConsent: serverToggleConsent,
        // Connecting wearables is a separate health-import task; expose a no-op
        // so the UI stays read-only for connections when signed in.
        toggleSource: () => {},
        exportData,
        exportFhirData,
        deleteAccount,
      };
    }

    // Offline / demo fallback.
    return {
      source: "demo",
      loading: false,
      consents: demo.consents.map((b) => ({
        id: b.id,
        title: b.title,
        purpose: b.purpose,
        enabled: b.enabled,
        required: b.id === "A",
      })),
      sources: demo.sources.map((s) => ({
        id: s.id,
        name: s.name,
        connected: s.connected,
        reliability: s.reliability,
        lastSync: s.lastSync,
      })),
      audit: demo.audit.map((a) => ({ id: a.id, event: a.event, date: a.date })),
      toggleConsent: demo.toggleConsent,
      toggleSource: demo.toggleSource,
      exportData,
      exportFhirData,
      deleteAccount,
    };
  }, [
    enabled,
    consentsQ.data,
    consentsQ.isLoading,
    connectionsQ.data,
    connectionsQ.isLoading,
    auditQ.data,
    auditQ.isLoading,
    serverToggleConsent,
    exportData,
    exportFhirData,
    deleteAccount,
    demo.consents,
    demo.sources,
    demo.audit,
    demo.toggleConsent,
    demo.toggleSource,
  ]);
}
