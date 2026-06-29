import { useSearch } from "wouter";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useUser } from "@clerk/react";
import {
  useGetMyPartnerApplication,
  getGetMyPartnerApplicationQueryKey,
} from "@workspace/api-client-react";

const STATUS_CONFIG: Record<
  string,
  { label: string; description: string; badgeClass: string }
> = {
  pending_review: {
    label: "In Prüfung",
    description:
      "Deine Bewerbung ist eingegangen und wird von unserem Team geprüft. Das dauert in der Regel 3–5 Werktage.",
    badgeClass: "bg-gray-100 text-gray-800 border-gray-300",
  },
  approved: {
    label: "Genehmigt",
    description:
      "Herzlich willkommen im FoodLoop Partner-Netzwerk! Du erhältst in Kürze weitere Informationen zur Einrichtung deines Partner-Profils.",
    badgeClass: "bg-black text-white border-black",
  },
  needs_more_info: {
    label: "Nachbesserung erforderlich",
    description:
      "Wir benötigen noch weitere Informationen oder Unterlagen. Bitte prüfe deine E-Mail.",
    badgeClass: "bg-gray-200 text-gray-900 border-gray-400",
  },
  rejected: {
    label: "Nicht genehmigt",
    description:
      "Deine Bewerbung wurde leider nicht genehmigt. Weitere Details findest du in der E-Mail, die wir dir geschickt haben.",
    badgeClass: "bg-gray-100 text-gray-600 border-gray-200",
  },
};

const STATUS_ICONS: Record<string, string> = {
  pending_review: "⏳",
  approved: "✓",
  needs_more_info: "✉",
  rejected: "✗",
};

const NEXT_STEPS: Record<string, string[]> = {
  pending_review: [
    "Unser Team prüft deine Angaben und Unterlagen.",
    "Falls etwas fehlt, erhältst du eine E-Mail mit konkreten Hinweisen.",
    "Nach erfolgreicher Prüfung wirst du per E-Mail benachrichtigt.",
    "Du erhältst dann Zugang zu deinem Partner-Dashboard.",
  ],
  approved: [
    "Richte dein Partner-Profil ein – du erhältst dazu eine E-Mail.",
    "Schalte deine Angebote frei und lege Preise fest.",
    "Dein Profil erscheint in der FoodLoop App.",
    "Verwalte Buchungen und Bewertungen in deinem Dashboard.",
  ],
  needs_more_info: [
    "Prüfe deine E-Mail nach konkreten Hinweisen unseres Teams.",
    "Schicke die angeforderten Unterlagen oder Angaben zurück.",
    "Deine Bewerbung wird danach erneut geprüft.",
  ],
  rejected: [
    "Prüfe deine E-Mail für eine detaillierte Begründung.",
    "Bei Fragen kannst du uns jederzeit direkt kontaktieren.",
  ],
};

function ApprovedCongratulations({ companyName }: { companyName?: string }) {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <div className="w-20 h-20 rounded-full bg-black flex items-center justify-center text-3xl mx-auto mb-6 text-white">
          ✓
        </div>
        <h1 className="text-3xl font-bold tracking-tight mb-3">
          Herzlichen Glückwunsch!
        </h1>
        {companyName && (
          <p className="text-base font-medium text-gray-700 mb-2">{companyName}</p>
        )}
        <p className="text-gray-500 text-sm mb-8">
          Deine Bewerbung wurde genehmigt. Du bist jetzt offiziell Teil des
          FoodLoop Partner-Netzwerks.
        </p>

        <div className="bg-white rounded-2xl border border-gray-200 p-6 text-left space-y-4 mb-8 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-700">Nächste Schritte</h2>
          <ol className="space-y-3">
            {NEXT_STEPS.approved.map((step, i) => (
              <li key={i} className="flex items-start gap-3 text-sm text-gray-600">
                <span className="w-5 h-5 rounded-full bg-black text-white text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button asChild className="bg-black text-white hover:bg-gray-800">
            <Link href="/dashboard">Zum Dashboard</Link>
          </Button>
          <Button asChild variant="outline" className="border-black">
            <a href="mailto:partner@foodloop.life">Frage stellen</a>
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function PartnerStatusPage() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const id = params.get("id");

  const { isLoaded, isSignedIn } = useUser();

  const { data: application, isLoading } = useGetMyPartnerApplication({
    query: {
      queryKey: getGetMyPartnerApplicationQueryKey(),
      enabled: !!isSignedIn,
      refetchInterval: 30_000,
      staleTime: 20_000,
    },
  });

  const status = application?.status ?? "pending_review";
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG["pending_review"];
  const icon = STATUS_ICONS[status] ?? STATUS_ICONS["pending_review"];
  const nextSteps = NEXT_STEPS[status] ?? NEXT_STEPS["pending_review"];
  const referenceId = application?.id ?? id;

  if (!isLoaded || isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-400 text-sm animate-pulse">Wird geladen …</div>
      </div>
    );
  }

  if (status === "approved") {
    return <ApprovedCongratulations companyName={application?.companyName} />;
  }

  const heading =
    status === "needs_more_info"
      ? "Weitere Informationen benötigt"
      : status === "rejected"
      ? "Bewerbung nicht genehmigt"
      : "Bewerbung eingegangen";

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <div className="w-16 h-16 rounded-full border-2 border-black flex items-center justify-center text-2xl mx-auto mb-6">
          {icon}
        </div>

        <div className={`inline-flex items-center gap-2 border rounded-full px-3 py-1 text-xs font-medium mb-4 ${config.badgeClass}`}>
          {config.label}
        </div>

        <h1 className="text-2xl font-bold tracking-tight mb-2">{heading}</h1>
        <p className="text-gray-500 text-sm mb-6">{config.description}</p>

        {referenceId && (
          <p className="text-xs text-gray-400 mb-8 font-mono bg-gray-100 rounded px-3 py-1 inline-block">
            Referenz: {referenceId}
          </p>
        )}

        <div className="bg-white rounded-2xl border border-gray-200 p-6 text-left space-y-4 mb-8 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-700">Was passiert als Nächstes?</h2>
          <ol className="space-y-3">
            {nextSteps.map((step, i) => (
              <li key={i} className="flex items-start gap-3 text-sm text-gray-600">
                <span className="w-5 h-5 rounded-full bg-black text-white text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </div>

        <p className="text-xs text-gray-400 mb-6">
          Diese Seite aktualisiert sich automatisch alle 30 Sekunden.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button asChild variant="outline" className="border-black">
            <Link href="/">Zur Startseite</Link>
          </Button>
          <Button asChild className="bg-black text-white hover:bg-gray-800">
            <a href="mailto:partner@foodloop.life">Frage stellen</a>
          </Button>
        </div>
      </div>
    </div>
  );
}
