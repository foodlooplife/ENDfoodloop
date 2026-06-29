import { useSearch } from "wouter";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const STATUS_CONFIG: Record<
  string,
  { label: string; description: string; color: string }
> = {
  pending_review: {
    label: "In Prüfung",
    description:
      "Deine Bewerbung ist eingegangen und wird von unserem Team geprüft. Das dauert in der Regel 3–5 Werktage.",
    color: "bg-gray-100 text-gray-800 border-gray-300",
  },
  approved: {
    label: "Genehmigt",
    description:
      "Herzlich willkommen im FoodLoop Partner-Netzwerk! Du erhältst in Kürze weitere Informationen zur Einrichtung deines Partner-Profils.",
    color: "bg-black text-white border-black",
  },
  needs_more_info: {
    label: "Nachbesserung erforderlich",
    description:
      "Wir benötigen noch weitere Informationen oder Unterlagen. Bitte prüfe deine E-Mail.",
    color: "bg-gray-200 text-gray-900 border-gray-400",
  },
  rejected: {
    label: "Nicht genehmigt",
    description:
      "Deine Bewerbung wurde leider nicht genehmigt. Weitere Details findest du in der E-Mail, die wir dir geschickt haben.",
    color: "bg-gray-100 text-gray-600 border-gray-200",
  },
};

const STATUS_ICONS: Record<string, string> = {
  pending_review: "⏳",
  approved: "✓",
  needs_more_info: "✉",
  rejected: "✗",
};

export default function PartnerStatusPage() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const id = params.get("id");

  const config = STATUS_CONFIG["pending_review"];
  const icon = STATUS_ICONS["pending_review"];

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        {/* Icon */}
        <div className="w-16 h-16 rounded-full border-2 border-black flex items-center justify-center text-2xl mx-auto mb-6">
          {icon}
        </div>

        {/* Heading */}
        <h1 className="text-2xl font-bold tracking-tight mb-2">
          Bewerbung eingegangen
        </h1>
        <p className="text-gray-500 text-sm mb-6">{config.description}</p>

        {id && (
          <p className="text-xs text-gray-400 mb-8 font-mono bg-gray-100 rounded px-3 py-1 inline-block">
            Referenz: {id}
          </p>
        )}

        {/* What happens next */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 text-left space-y-4 mb-8 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-700">Was passiert als Nächstes?</h2>
          <ol className="space-y-3">
            {[
              "Unser Team prüft deine Angaben und Unterlagen.",
              "Falls etwas fehlt, erhältst du eine E-Mail mit konkreten Hinweisen.",
              "Nach erfolgreicher Prüfung wirst du per E-Mail benachrichtigt.",
              "Du erhältst dann Zugang zu deinem Partner-Dashboard.",
            ].map((step, i) => (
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
