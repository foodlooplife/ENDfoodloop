import { useSearch, useLocation } from "wouter";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { LogoMark, BrandLoading } from "@/components/brand";
import { useUser } from "@clerk/react";
import { Lock } from "lucide-react";
import {
  useGetMyPartnerApplication,
  getGetMyPartnerApplicationQueryKey,
} from "@workspace/api-client-react";

const STATUS_CONFIG: Record<
  string,
  { label: string; description: string; color: string; icon: string }
> = {
  pending_review: {
    label: "In Prüfung",
    description:
      "Deine Bewerbung ist eingegangen und wird von unserem Team geprüft. Das dauert in der Regel 3–5 Werktage.",
    color: "bg-gray-100 text-gray-800 border-gray-300",
    icon: "⏳",
  },
  approved: {
    label: "Genehmigt",
    description:
      "Herzlich willkommen im FoodLoop Partner-Netzwerk! Richte jetzt dein öffentliches Profil ein, damit du in der FoodLoop App erscheinst.",
    color: "bg-black text-white border-black",
    icon: "✓",
  },
  needs_more_info: {
    label: "Nachbesserung erforderlich",
    description:
      "Wir benötigen noch weitere Informationen oder Unterlagen. Bitte prüfe deine E-Mail.",
    color: "bg-gray-200 text-gray-900 border-gray-400",
    icon: "✉",
  },
  rejected: {
    label: "Nicht genehmigt",
    description:
      "Deine Bewerbung wurde leider nicht genehmigt. Weitere Details findest du in der E-Mail, die wir dir geschickt haben.",
    color: "bg-gray-100 text-gray-600 border-gray-200",
    icon: "✗",
  },
};

const NEXT_STEPS: Record<string, string[]> = {
  pending_review: [
    "Unser Team prüft deine Angaben und Unterlagen.",
    "Falls etwas fehlt, erhältst du eine E-Mail mit konkreten Hinweisen.",
    "Nach erfolgreicher Prüfung wirst du per E-Mail benachrichtigt.",
    "Du erhältst dann Zugang zu deinem Partner-Dashboard.",
  ],
  approved: [
    "Melde dich im Partner-Dashboard an.",
    "Richte dein öffentliches Profil ein (Logo, Fotos, Angebote, Öffnungszeiten).",
    "Dein Profil erscheint automatisch im FoodLoop Connect-Bereich.",
    "FoodLoop-Nutzer werden passend zu deinen Gesundheitssäulen empfohlen.",
  ],
  needs_more_info: [
    "Prüfe die E-Mail, die wir dir geschickt haben.",
    "Ergänze die fehlenden Unterlagen oder Informationen.",
    "Reiche deine Bewerbung erneut ein.",
  ],
  rejected: [
    "Lies die Begründung in unserer E-Mail.",
    "Du kannst deine Unterlagen überarbeiten und dich erneut bewerben.",
    "Bei Fragen erreichst du uns unter partner@foodloop.life.",
  ],
};

const headingByStatus: Record<string, string> = {
  pending_review: "Bewerbung eingegangen",
  approved: "Bewerbung genehmigt",
  needs_more_info: "Weitere Informationen benötigt",
  rejected: "Bewerbung nicht genehmigt",
};

export default function PartnerStatusPage() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const id = params.get("id");

  const { isLoaded, isSignedIn } = useUser();
  const [, setLocation] = useLocation();

  const { data: application, isLoading } = useGetMyPartnerApplication({
    query: {
      queryKey: getGetMyPartnerApplicationQueryKey(),
      enabled: !!isSignedIn,
      refetchInterval: 30_000,
      staleTime: 20_000,
    },
  });

  const statusKey = application?.status ?? "pending_review";
  const config = STATUS_CONFIG[statusKey] ?? STATUS_CONFIG["pending_review"];
  const steps = NEXT_STEPS[statusKey] ?? NEXT_STEPS["pending_review"];
  const isApproved = statusKey === "approved";
  const referenceId = application?.id ?? id;

  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <BrandLoading />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-sm mx-auto px-4 py-20 text-center">
          <div className="w-16 h-16 rounded-full border-2 border-black flex items-center justify-center mx-auto mb-6 shadow-soft">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight mb-2">
            Anmeldung erforderlich
          </h1>
          <p className="text-gray-500 text-sm mb-8">
            Bitte melde dich an, um den Status deiner Bewerbung zu sehen.
          </p>
          <Button
            className="bg-black text-white hover:bg-gray-800 w-full"
            onClick={() => {
              const returnTo = encodeURIComponent(
                window.location.pathname + window.location.search,
              );
              setLocation(`/sign-in?redirect_url=${returnTo}`);
            }}
          >
            Jetzt anmelden
          </Button>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <BrandLoading />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        {/* Logo */}
        <LogoMark className="mx-auto mb-6 h-8 w-8 text-black/70" />
        {/* Icon */}
        <div className="w-16 h-16 rounded-full border-2 border-black flex items-center justify-center text-2xl mx-auto mb-6 shadow-soft">
          {config.icon}
        </div>

        {/* Badge */}
        <div className="inline-flex mb-4">
          <span
            className={`text-xs font-semibold px-3 py-1 rounded-full border ${config.color}`}
          >
            {config.label}
          </span>
        </div>

        {/* Heading */}
        <h1 className="text-2xl font-bold tracking-tight mb-2">
          {headingByStatus[statusKey] ?? "Bewerbung eingegangen"}
        </h1>
        <p className="text-gray-500 text-sm mb-6">{config.description}</p>

        {referenceId && (
          <p className="text-xs text-gray-400 mb-8 font-mono bg-gray-100 rounded px-3 py-1 inline-block">
            Referenz: {referenceId}
          </p>
        )}

        {/* Primary CTA for approved partners */}
        {isApproved && (
          <div className="mb-8">
            <Button
              asChild
              className="bg-black text-white hover:bg-gray-800 w-full sm:w-auto px-8"
            >
              <Link href="/partner/profile">Profil jetzt einrichten →</Link>
            </Button>
          </div>
        )}

        {/* What happens next */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 text-left space-y-4 mb-8 shadow-soft">
          <h2 className="text-sm font-semibold text-gray-700">
            {isApproved ? "Nächste Schritte" : "Was passiert als Nächstes?"}
          </h2>
          <ol className="space-y-3">
            {steps.map((step, i) => (
              <li
                key={i}
                className="flex items-start gap-3 text-sm text-gray-600"
              >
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
          {!isApproved && (
            <Button asChild className="bg-black text-white hover:bg-gray-800">
              <a href="mailto:partner@foodloop.life">Frage stellen</a>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
