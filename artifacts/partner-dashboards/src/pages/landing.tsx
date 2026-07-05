import { Link } from "wouter";
import { Show, useClerk } from "@clerk/react";
import {
  BarChart3,
  CalendarCheck,
  CheckCircle,
  ChevronRight,
  Dumbbell,
  Flower2,
  Footprints,
  Globe,
  Handshake,
  HeartPulse,
  Microscope,
  Pill,
  Salad,
  Stethoscope,
  Target,
  Snowflake,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Zap,
} from "lucide-react";
import { LogoMark } from "@/components/brand";

const BENEFITS = [
  {
    icon: Users,
    title: "Direkte Reichweite",
    body: "Erscheine gezielt für FoodLoop-Nutzer, deren Biological Score genau dein Angebot braucht — kein Streuverlust, nur relevante Leads.",
  },
  {
    icon: BarChart3,
    title: "Echtzeit-Analytics",
    body: "Anonymisierte Aggregat-Daten zeigen dir, wie gut dein Angebot zu den Gesundheitszielen deiner Kunden passt — datenschutzkonform.",
  },
  {
    icon: CalendarCheck,
    title: "Direkte Buchungen",
    body: "Nimm Buchungsanfragen direkt über die App entgegen. Kein Drittanbieter, keine versteckten Gebühren.",
  },
];

const STEPS = [
  { num: 1, title: "Bewerben", body: "Fülle den Bewerbungs-Wizard aus — dauert ca. 5 Minuten." },
  { num: 2, title: "Prüfung", body: "Unser Team prüft deine Unterlagen innerhalb von 3–5 Werktagen." },
  { num: 3, title: "Profil einrichten", body: "Richte Logo, Fotos, Services und Öffnungszeiten ein." },
  { num: 4, title: "Nutzer gewinnen", body: "Werde automatisch passenden FoodLoop-Nutzern empfohlen." },
];

const CATEGORIES = [
  { label: "Fitnessstudio", icon: Dumbbell },
  { label: "Run Club", icon: Footprints },
  { label: "Physio / Reha", icon: HeartPulse },
  { label: "Ernährungsberatung", icon: Salad },
  { label: "Personal Coaching", icon: Target },
  { label: "Recovery Studio", icon: Snowflake },
  { label: "Labor / Diagnostik", icon: Microscope },
  { label: "Yoga / Meditation", icon: Flower2 },
  { label: "Sportmedizin", icon: Stethoscope },
  { label: "Supplement-Marke", icon: Pill },
  { label: "Food-Marke", icon: UtensilsCrossed },
];

const TESTIMONIALS = [
  {
    name: "Moritz K.",
    role: "Inhaber, Prime Fitness München",
    quote:
      "Seit der FoodLoop-Partnerschaft bekommen wir spürbar mehr qualifizierte Neuanmeldungen — und die Absprungquote ist deutlich gesunken.",
  },
  {
    name: "Jana M.",
    role: "Gründerin, IsarLauf Run Club",
    quote:
      "Unsere Events sind jetzt immer ausgebucht. Der Loop-Match-Algorithmus bringt uns Läufer, die wirklich zu uns passen.",
  },
  {
    name: "Dr. Tobias R.",
    role: "Leiter, Isar Reha Zentrum",
    quote:
      "Wir erreichen Patienten schon in der Aufbauphase — bevor sie in schlechte Gewohnheiten zurückfallen.",
  },
];

function SignedInLandingLink() {
  const { signOut } = useClerk();
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
  return (
    <button
      type="button"
      onClick={() => signOut({ redirectUrl: basePath || "/" })}
      className="hidden sm:inline-flex items-center text-sm text-gray-500 hover:text-black transition-colors"
    >
      Abmelden
    </button>
  );
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-white text-black font-sans">

      {/* ─── Sticky header ──────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-gray-100 glass">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 hover:opacity-70 transition-opacity">
            <LogoMark className="h-7 w-7" />
            <span className="font-semibold text-lg tracking-tight">
              FoodLoop <span className="font-normal text-gray-400">Partner</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Show when="signed-out">
              <Link
                href="/sign-in"
                className="hidden sm:inline-flex items-center text-sm text-gray-500 hover:text-black transition-colors"
              >
                Anmelden
              </Link>
            </Show>
            <Show when="signed-in">
              <SignedInLandingLink />
            </Show>
            <Link
              href="/partner/apply"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black text-white text-sm font-semibold shadow-soft hover:bg-gray-800 transition-colors"
            >
              Jetzt bewerben
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* ─── Hero ───────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-black text-white">
        <LogoMark decorative className="pointer-events-none absolute -right-24 -top-24 h-[28rem] w-[28rem] text-white/[0.05] sm:-right-16 sm:-top-16" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-8 pt-24 pb-28 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/20 text-xs text-white/70 mb-8">
            <Zap className="h-3.5 w-3.5" />
            FoodLoop Partner-Netzwerk
          </div>

          <LogoMark className="mx-auto mb-8 h-12 w-12 text-white/90" />

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.05] mb-6">
            Alles verbunden.
            <br />
            <span className="text-white/60">Partner werden bei FoodLoop.</span>
          </h1>

          <p className="text-lg sm:text-xl text-white/70 max-w-2xl mx-auto mb-10 leading-relaxed">
            Erreiche gesundheitsbewusste Nutzer in deiner Stadt — algorithmisch auf ihre
            Gesundheitsziele zugeschnitten. Kein Streuverlust.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/partner/apply"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-white text-black font-semibold text-base shadow-floating hover:bg-gray-100 transition-colors"
            >
              Jetzt Partner werden
              <ChevronRight className="h-4 w-4" />
            </Link>
            <a
              href="#wie-es-funktioniert"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl border border-white/20 text-white font-medium text-base hover:bg-white/10 transition-colors"
            >
              Mehr erfahren
            </a>
          </div>
        </div>
      </section>

      {/* ─── Benefits ────────────────────────────────────────────────────── */}
      <section className="py-20 border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-8">
          <div className="text-center mb-14">
            <p className="text-xs font-semibold tracking-widest text-gray-400 uppercase mb-3">Warum FoodLoop</p>
            <h2 className="text-3xl font-bold tracking-tight">Drei Gründe, Partner zu werden</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {BENEFITS.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-2xl border border-gray-100 bg-white p-7 shadow-soft hover:shadow-elevated hover:-translate-y-0.5 transition-all duration-300">
                <div className="w-11 h-11 rounded-2xl bg-black flex items-center justify-center mb-5">
                  <Icon className="h-5 w-5 text-white" />
                </div>
                <h3 className="text-lg font-semibold mb-2">{title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── How it works ────────────────────────────────────────────────── */}
      <section id="wie-es-funktioniert" className="py-20 bg-gray-50 border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-8">
          <div className="text-center mb-14">
            <p className="text-xs font-semibold tracking-widest text-gray-400 uppercase mb-3">Ablauf</p>
            <h2 className="text-3xl font-bold tracking-tight">In 4 Schritten zu deinem Profil</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {STEPS.map(({ num, title, body }) => (
              <div key={num} className="relative">
                <div className="w-10 h-10 rounded-full border-2 border-black flex items-center justify-center font-bold text-sm mb-4">
                  {num}
                </div>
                <h3 className="font-semibold mb-1">{title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{body}</p>
                {num < 4 && (
                  <div className="hidden lg:block absolute top-5 left-full w-full h-px bg-gray-200 -translate-x-1/2" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Partner categories ──────────────────────────────────────────── */}
      <section className="py-20 border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-8">
          <div className="text-center mb-14">
            <p className="text-xs font-semibold tracking-widest text-gray-400 uppercase mb-3">Kategorien</p>
            <h2 className="text-3xl font-bold tracking-tight">Für wen ist FoodLoop Partner?</h2>
            <p className="text-gray-500 mt-3 max-w-xl mx-auto">
              Von Studios über Diagnostik-Labs bis hin zu Food-Brands — wir akzeptieren alle seriösen
              Gesundheits- und Wellness-Anbieter.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {CATEGORIES.map(({ label, icon: Icon }) => (
              <div
                key={label}
                className="flex items-center gap-3 px-4 py-3 rounded-2xl border border-gray-100 bg-white hover:border-gray-300 hover:shadow-soft transition-all cursor-default"
              >
                <Icon className="h-4.5 w-4.5 text-black shrink-0" />
                <span className="text-sm font-medium text-gray-800">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Testimonials ────────────────────────────────────────────────── */}
      <section className="py-20 bg-gray-50 border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-8">
          <div className="text-center mb-14">
            <p className="text-xs font-semibold tracking-widest text-gray-400 uppercase mb-3">Stimmen</p>
            <h2 className="text-3xl font-bold tracking-tight">Was Partner sagen</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {TESTIMONIALS.map(({ name, role, quote }) => (
              <div key={name} className="rounded-2xl border border-gray-200 bg-white p-7 shadow-soft">
                <div className="flex gap-0.5 mb-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <span key={i} className="text-black text-sm">★</span>
                  ))}
                </div>
                <p className="text-sm text-gray-700 leading-relaxed mb-5">&ldquo;{quote}&rdquo;</p>
                <div>
                  <div className="font-semibold text-sm">{name}</div>
                  <div className="text-xs text-gray-400 mt-0.5">{role}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── What you get ────────────────────────────────────────────────── */}
      <section className="py-20 border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div>
              <p className="text-xs font-semibold tracking-widest text-gray-400 uppercase mb-4">Inklusive</p>
              <h2 className="text-3xl font-bold tracking-tight mb-6">Alles, was du brauchst</h2>
              <ul className="space-y-3">
                {[
                  "Öffentliches Partner-Profil in der FoodLoop App",
                  "Loop-Match-Algorithmus: automatische Nutzer-Empfehlungen",
                  "Buchungsanfragen direkt über die App",
                  "Anonymisierte Aggregate-Analytics",
                  "Partner-Dashboard mit Echtzeit-Daten",
                  "Onboarding-Support durch unser Team",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-3 text-sm text-gray-700">
                    <CheckCircle className="h-4 w-4 text-black shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {[
                { icon: Globe, label: "Öffentliches Profil" },
                { icon: TrendingUp, label: "Loop-Match Score" },
                { icon: Users, label: "Nutzer-Analytics" },
                { icon: Handshake, label: "Direktbuchungen" },
              ].map(({ icon: Icon, label }) => (
                <div key={label} className="rounded-2xl border border-gray-100 bg-white p-6 flex flex-col items-center gap-3 shadow-soft hover:shadow-elevated transition-shadow text-center">
                  <div className="w-10 h-10 rounded-2xl bg-gray-50 border border-gray-100 flex items-center justify-center">
                    <Icon className="h-5 w-5 text-black" />
                  </div>
                  <span className="text-sm font-medium">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── CTA Banner ──────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden py-20 bg-black text-white">
        <LogoMark decorative className="pointer-events-none absolute -left-16 -bottom-16 h-72 w-72 text-white/[0.06]" />
        <div className="relative max-w-2xl mx-auto px-4 sm:px-8 text-center">
          <LogoMark className="mx-auto mb-6 h-9 w-9 text-white/80" />
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mb-4">
            Bereit, Partner zu werden?
          </h2>
          <p className="text-white/60 text-lg mb-10">
            Bewirb dich jetzt — kostenlos, unverbindlich, in 5 Minuten.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/partner/apply"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-white text-black font-semibold text-base shadow-floating hover:bg-gray-100 transition-colors"
            >
              Jetzt bewerben
              <ChevronRight className="h-4 w-4" />
            </Link>
            <a
              href="mailto:partner@foodloop.life"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl border border-white/20 text-white font-medium text-base hover:bg-white/10 transition-colors"
            >
              Fragen? Schreib uns
            </a>
          </div>
        </div>
      </section>

      {/* ─── Footer / Demo dashboards ────────────────────────────────────── */}
      <footer className="py-10 border-t border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-gray-400">
          <div className="flex items-center gap-2">
            <LogoMark decorative className="h-5 w-5" opacity={0.5} />
            <span>© 2026 FoodLoop GmbH</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/partner/apply" className="hover:text-black transition-colors">
              Partner werden
            </Link>
            <Link href="/partner/status" className="hover:text-black transition-colors">
              Bewerbungsstatus
            </Link>
            <Show when="signed-out">
              <Link href="/sign-in" className="hover:text-black transition-colors">
                Anmelden
              </Link>
            </Show>
            <Link href="/gym" className="hover:text-black transition-colors">
              Demo-Dashboards
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
