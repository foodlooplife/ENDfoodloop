import { useState } from "react";
import { useAuth } from "@clerk/react";
import {
  useGetPartnerBookings,
  useUpdatePartnerBookingStatus,
  getGetPartnerBookingsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  RefreshCw,
  User,
  Hash,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

type BookingStatus = "pending" | "confirmed" | "cancelled" | "completed";
type FilterStatus = "all" | BookingStatus;

interface Booking {
  id: string;
  partnerId: string;
  partnerName: string;
  sessionDate: string;
  sessionTime: string;
  sessionType: string;
  status: BookingStatus;
  notes: string | null;
  confirmationCode: string;
  createdAt: string;
  updatedAt: string;
}

function statusBadge(status: BookingStatus) {
  switch (status) {
    case "pending":
      return (
        <Badge variant="outline" className="text-neutral-700 border-neutral-400 bg-neutral-100">
          Ausstehend
        </Badge>
      );
    case "confirmed":
      return (
        <Badge variant="outline" className="text-white border-neutral-900 bg-neutral-900">
          Bestätigt
        </Badge>
      );
    case "cancelled":
      return (
        <Badge variant="outline" className="text-neutral-500 border-neutral-300">
          Storniert
        </Badge>
      );
    case "completed":
      return (
        <Badge variant="outline" className="text-neutral-700 border-neutral-400 bg-neutral-100">
          Abgeschlossen
        </Badge>
      );
  }
}

function formatDate(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

const FILTER_OPTIONS: { label: string; value: FilterStatus }[] = [
  { label: "Alle", value: "all" },
  { label: "Ausstehend", value: "pending" },
  { label: "Bestätigt", value: "confirmed" },
  { label: "Storniert", value: "cancelled" },
  { label: "Abgeschlossen", value: "completed" },
];

export default function PartnerBookingsPage() {
  const { getToken } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [actionId, setActionId] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useGetPartnerBookings({
    query: { queryKey: getGetPartnerBookingsQueryKey() },
  });

  const updateStatus = useUpdatePartnerBookingStatus({
    mutation: {
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: getGetPartnerBookingsQueryKey() });
      },
    },
  });

  const handleUpdateStatus = async (
    bookingId: string,
    status: "confirmed" | "cancelled",
  ) => {
    setActionId(bookingId);
    try {
      await updateStatus.mutateAsync({ id: bookingId, data: { status } });
      toast({
        title: status === "confirmed" ? "Buchung bestätigt" : "Buchung abgelehnt",
        description:
          status === "confirmed"
            ? "Der Gast wurde benachrichtigt."
            : "Die Buchung wurde storniert.",
      });
    } catch {
      toast({
        title: "Fehler",
        description: "Aktion fehlgeschlagen. Bitte versuche es erneut.",
        variant: "destructive",
      });
    } finally {
      setActionId(null);
    }
  };

  const bookings: Booking[] = (data as any)?.bookings ?? [];
  const filtered =
    filter === "all" ? bookings : bookings.filter((b) => b.status === filter);

  const pendingCount = bookings.filter((b) => b.status === "pending").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 tracking-tight">
            Buchungen
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Verwalte eingehende Buchungsanfragen deiner Gäste.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          className="gap-2"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Aktualisieren
        </Button>
      </div>

      {/* Pending alert */}
      {pendingCount > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-neutral-300 bg-neutral-50 px-4 py-3">
          <div className="h-2 w-2 rounded-full bg-neutral-900 shrink-0" />
          <p className="text-sm text-neutral-700">
            <span className="font-semibold">{pendingCount}</span>{" "}
            {pendingCount === 1
              ? "Buchungsanfrage wartet auf deine Bestätigung."
              : "Buchungsanfragen warten auf deine Bestätigung."}
          </p>
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setFilter(opt.value)}
            className={[
              "px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors",
              filter === opt.value
                ? "bg-neutral-900 text-white"
                : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200",
            ].join(" ")}
          >
            {opt.label}
            {opt.value === "pending" && pendingCount > 0 && (
              <span className="ml-1.5 inline-flex items-center justify-center h-4 w-4 rounded-full bg-neutral-900 text-white text-[10px]">
                {pendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <RefreshCw className="h-5 w-5 animate-spin text-neutral-400" />
          <span className="ml-2 text-sm text-neutral-500">Lädt …</span>
        </div>
      )}

      {/* Error */}
      {error && !isLoading && (
        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-6 py-10 text-center">
          <p className="text-sm text-neutral-500">
            Buchungen konnten nicht geladen werden.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => void refetch()}
          >
            Erneut versuchen
          </Button>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && filtered.length === 0 && (
        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-6 py-12 text-center">
          <Calendar className="h-8 w-8 text-neutral-300 mx-auto" />
          <p className="mt-3 text-sm font-medium text-neutral-600">
            {filter === "all"
              ? "Noch keine Buchungen"
              : `Keine Buchungen mit Status „${FILTER_OPTIONS.find((o) => o.value === filter)?.label}"`}
          </p>
          <p className="mt-1 text-xs text-neutral-400">
            Sobald Nutzer Buchungen erstellen, erscheinen sie hier.
          </p>
        </div>
      )}

      {/* Booking cards */}
      {!isLoading && !error && filtered.length > 0 && (
        <div className="space-y-3">
          {filtered.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              actionId={actionId}
              onConfirm={() => void handleUpdateStatus(booking.id, "confirmed")}
              onReject={() => void handleUpdateStatus(booking.id, "cancelled")}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function BookingCard({
  booking,
  actionId,
  onConfirm,
  onReject,
}: {
  booking: Booking;
  actionId: string | null;
  onConfirm: () => void;
  onReject: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const busy = actionId === booking.id;

  return (
    <div
      className={[
        "rounded-2xl border bg-white transition-shadow duration-300",
        booking.status === "pending"
          ? "border-neutral-400 shadow-soft"
          : "border-neutral-200",
      ].join(" ")}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-neutral-900 text-sm">
                {booking.sessionType}
              </span>
              {statusBadge(booking.status)}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-neutral-500">
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                {formatDate(booking.sessionDate)}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                {booking.sessionTime}
              </span>
              <span className="flex items-center gap-1.5">
                <Hash className="h-3.5 w-3.5" />
                {booking.confirmationCode}
              </span>
            </div>
          </div>

          <button
            onClick={() => setExpanded((v) => !v)}
            className="p-1 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-400"
            aria-label="Details"
          >
            <ChevronDown
              className={[
                "h-4 w-4 transition-transform",
                expanded ? "rotate-180" : "",
              ].join(" ")}
            />
          </button>
        </div>

        {/* Actions for pending bookings */}
        {booking.status === "pending" && (
          <div className="flex gap-2 mt-3 pt-3 border-t border-neutral-100">
            <Button
              size="sm"
              onClick={onConfirm}
              disabled={busy}
              className="gap-1.5 flex-1 bg-neutral-900 hover:bg-neutral-800"
            >
              <CheckCircle className="h-3.5 w-3.5" />
              Bestätigen
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onReject}
              disabled={busy}
              className="gap-1.5 flex-1 text-neutral-600"
            >
              <XCircle className="h-3.5 w-3.5" />
              Ablehnen
            </Button>
          </div>
        )}
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="px-4 pb-4 border-t border-neutral-100 pt-3 space-y-1.5 text-xs text-neutral-500">
          <div className="flex items-center gap-1.5">
            <User className="h-3.5 w-3.5" />
            <span>Partner-ID: {booking.partnerId}</span>
          </div>
          {booking.notes && (
            <div className="mt-2 rounded-lg bg-neutral-50 border border-neutral-100 p-2.5 text-neutral-600">
              <span className="font-medium">Hinweise: </span>{booking.notes}
            </div>
          )}
          <div className="text-neutral-400 mt-1">
            Erstellt: {new Date(booking.createdAt).toLocaleString("de-DE")}
          </div>
        </div>
      )}
    </div>
  );
}
