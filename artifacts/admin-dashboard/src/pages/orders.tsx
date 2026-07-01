import { useState } from "react";
import {
  ShoppingCart,
  RefreshCw,
  Filter,
  Hash,
  CalendarRange,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useListAdminShopOrders } from "@workspace/api-client-react";

const STATUS_OPTIONS = ["confirmed", "shipped", "delivered", "cancelled"];

function formatEur(cents: number) {
  return `€ ${(cents / 100).toFixed(2).replace(".", ",")}`;
}

function formatDate(iso: string | Date) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "confirmed":
      return <Badge className="bg-black text-white">Bestätigt</Badge>;
    case "shipped":
      return <Badge variant="outline">Versandt</Badge>;
    case "delivered":
      return <Badge variant="secondary">Geliefert</Badge>;
    case "cancelled":
      return (
        <Badge variant="outline" className="text-muted-foreground">
          Storniert
        </Badge>
      );
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

export default function OrdersAdminPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [applied, setApplied] = useState<{
    status?: string;
    from?: string;
    to?: string;
  }>({});

  const queryParams = {
    ...(applied.status ? { status: applied.status } : {}),
    ...(applied.from ? { from: new Date(applied.from).toISOString() } : {}),
    ...(applied.to
      ? { to: new Date(applied.to + "T23:59:59").toISOString() }
      : {}),
  };

  const { data, isLoading, refetch, isFetching } = useListAdminShopOrders(
    queryParams,
    { query: { queryKey: ["admin-shop-orders", queryParams] } },
  );

  const orders = data?.orders ?? [];

  function applyFilters() {
    setApplied({
      status: statusFilter !== "all" ? statusFilter : undefined,
      from: fromDate || undefined,
      to: toDate || undefined,
    });
  }

  function resetFilters() {
    setStatusFilter("all");
    setFromDate("");
    setToDate("");
    setApplied({});
  }

  const totalRevenue = orders.reduce((s, o) => s + o.totalCents, 0);

  return (
    <div className="p-8 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Bestellungen</h1>
          <p className="text-muted-foreground mt-1">
            Alle Shop-Bestellungen einsehen und filtern
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
          Aktualisieren
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          {
            label: "Bestellungen gesamt",
            value: isLoading ? "…" : orders.length,
            icon: ShoppingCart,
          },
          {
            label: "Umsatz (gefiltert)",
            value: isLoading ? "…" : formatEur(totalRevenue),
            icon: Hash,
          },
          {
            label: "Ø Bestellwert",
            value:
              isLoading || orders.length === 0
                ? "…"
                : formatEur(Math.round(totalRevenue / orders.length)),
            icon: CalendarRange,
          },
          {
            label: "Artikel gesamt",
            value: isLoading
              ? "…"
              : orders.reduce((s, o) => s + o.itemCount, 0),
            icon: Filter,
          },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {label}
              </CardTitle>
              <Icon className="w-4 h-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Filter className="w-4 h-4" /> Filter
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="space-y-1">
              <Label>Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Alle</SelectItem>
                  {STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Von (Datum)</Label>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Bis (Datum)</Label>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={applyFilters} className="flex-1">
                Anwenden
              </Button>
              <Button variant="outline" onClick={resetFilters}>
                Zurücksetzen
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Orders Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5" /> Bestellungen ({orders.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center gap-2 py-8 text-muted-foreground">
              <RefreshCw className="w-4 h-4 animate-spin" /> Lade…
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Bestellnr.</TableHead>
                  <TableHead>Nutzer-ID</TableHead>
                  <TableHead>Datum</TableHead>
                  <TableHead className="text-right">Summe</TableHead>
                  <TableHead className="text-center">Artikel</TableHead>
                  <TableHead>Zahlung</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="font-mono text-xs">
                      <span
                        className="font-semibold"
                        title={o.id}
                      >
                        #{o.confirmationCode}
                      </span>
                    </TableCell>
                    <TableCell
                      className="font-mono text-xs text-muted-foreground max-w-[120px] truncate"
                      title={o.userId}
                    >
                      {o.userId}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                      {formatDate(o.createdAt)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-medium">
                      {formatEur(o.totalCents)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="secondary">{o.itemCount}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {o.paymentMethod}
                      {o.codeApplied ? (
                        <span className="ml-1 text-xs text-muted-foreground">
                          ({o.codeApplied})
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={o.status} />
                    </TableCell>
                  </TableRow>
                ))}
                {orders.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center text-muted-foreground py-8"
                    >
                      Keine Bestellungen gefunden
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
