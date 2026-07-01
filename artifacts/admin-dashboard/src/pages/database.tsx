import { useState } from "react";
import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { Database, ChevronRight, ChevronLeft, RefreshCw, Table2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

const API = import.meta.env.VITE_API_BASE_URL ?? "";

interface TableMeta {
  table_name: string;
  col_count: string | number;
  row_estimate: string | number | null;
}

interface TableData {
  table: string;
  total: number;
  limit: number;
  offset: number;
  rows: Record<string, unknown>[];
}

function useAdminFetch<T>(path: string, enabled = true) {
  const { getToken } = useAuth();
  return useQuery<T>({
    queryKey: [path],
    enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const token = await getToken();
      const res = await fetch(`${API}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`${res.status}`);
      return res.json() as Promise<T>;
    },
  });
}

function fmtNum(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  const n = Number(v);
  return isNaN(n) ? "—" : n.toLocaleString("de-DE");
}

function CellValue({ v }: { v: unknown }) {
  if (v === null || v === undefined) return <span className="text-muted-foreground italic text-xs">null</span>;
  if (typeof v === "boolean") return <span className="font-mono text-xs">{String(v)}</span>;
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  const truncated = s.length > 80 ? s.slice(0, 80) + "…" : s;
  return (
    <span className="font-mono text-xs whitespace-nowrap" title={s}>
      {truncated}
    </span>
  );
}

function TableBrowser({ tableName, onBack }: { tableName: string; onBack: () => void }) {
  const { getToken } = useAuth();
  const [offset, setOffset] = useState(0);
  const limit = 50;

  const path = `/api/admin/db/tables/${tableName}?limit=${limit}&offset=${offset}`;
  const { data, isLoading, error, refetch } = useQuery<TableData>({
    queryKey: [path, offset],
    staleTime: 15_000,
    queryFn: async () => {
      const token = await getToken();
      const res = await fetch(`${API}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`${res.status}`);
      return res.json() as Promise<TableData>;
    },
  });

  const columns = data?.rows[0] ? Object.keys(data.rows[0]) : [];
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / limit);
  const page = Math.floor(offset / limit) + 1;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ChevronLeft className="h-4 w-4 mr-1" />
          Zurück
        </Button>
        <div className="flex items-center gap-2">
          <Table2 className="h-4 w-4 text-muted-foreground" />
          <h1 className="text-lg font-semibold font-mono">{tableName}</h1>
        </div>
        <Badge variant="outline">{fmtNum(total)} Zeilen</Badge>
        <Button variant="ghost" size="sm" onClick={() => refetch()} className="ml-auto">
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
      </div>

      {isLoading && (
        <div className="flex justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {error && (
        <p className="text-sm text-muted-foreground">Fehler beim Laden der Tabelle.</p>
      )}

      {data && columns.length > 0 && (
        <>
          <div className="rounded-lg border border-border overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  {columns.map((col) => (
                    <th
                      key={col}
                      className="px-3 py-2 text-left text-xs font-medium text-muted-foreground font-mono whitespace-nowrap"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, i) => (
                  <tr
                    key={i}
                    className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors"
                  >
                    {columns.map((col) => (
                      <td key={col} className="px-3 py-2 align-top max-w-[240px]">
                        <CellValue v={row[col]} />
                      </td>
                    ))}
                  </tr>
                ))}
                {data.rows.length === 0 && (
                  <tr>
                    <td colSpan={columns.length} className="px-3 py-8 text-center text-sm text-muted-foreground">
                      Keine Einträge in dieser Tabelle.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>Seite {page} von {totalPages} · {fmtNum(total)} Einträge</span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - limit))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset + limit >= total}
                  onClick={() => setOffset(offset + limit)}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function DatabasePage() {
  const [selected, setSelected] = useState<string | null>(null);
  const { data, isLoading, error, refetch } = useAdminFetch<{ tables: TableMeta[] }>("/api/admin/db/tables");

  if (selected) {
    return <TableBrowser tableName={selected} onBack={() => setSelected(null)} />;
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Database className="h-5 w-5 text-muted-foreground" />
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Datenbank</h1>
            <p className="text-sm text-muted-foreground">
              {data ? `${data.tables.length} Tabellen` : "Lade Tabellen…"}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={() => refetch()}>
          <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
          Aktualisieren
        </Button>
      </div>

      {isLoading && (
        <div className="flex justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {error && (
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground">Fehler beim Laden der Tabellenübersicht.</p>
          </CardContent>
        </Card>
      )}

      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.tables.map((t) => (
            <button
              key={t.table_name}
              type="button"
              onClick={() => setSelected(t.table_name)}
              className="text-left"
            >
              <Card className="hover:border-foreground/30 transition-colors cursor-pointer group">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm font-mono font-medium group-hover:text-foreground flex items-center justify-between">
                    {t.table_name}
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>~{fmtNum(t.row_estimate)} Zeilen</span>
                    <span>·</span>
                    <span>{fmtNum(t.col_count)} Spalten</span>
                  </div>
                </CardContent>
              </Card>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
