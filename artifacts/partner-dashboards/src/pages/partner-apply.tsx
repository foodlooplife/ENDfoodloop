import { useState, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { useSubmitPartnerApplication } from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";
import { useUser, SignIn, SignUp } from "@clerk/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Clock, Euro, FileText, Plus, Trash2, Upload, ImageIcon } from "lucide-react";

// ─── Constants ─────────────────────────────────────────────────────────────

const TOTAL_STEPS = 6;

const PARTNER_TYPES = [
  { value: "gym",             label: "Studio / Gym",           desc: "Fitnessstudio, Crossfit, Kampfsport" },
  { value: "physiotherapist", label: "Physio / Therapie",      desc: "Physiotherapie, Sportmedizin, Reha" },
  { value: "dietitian",       label: "Ernährung / Coaching",   desc: "Ernährungsberatung, Personal Coach" },
  { value: "run_club",        label: "Run Club",                desc: "Laufgruppen, Outdoor-Training" },
  { value: "recovery_studio", label: "Recovery / Wellness",     desc: "Sauna, Kältekammer, Yoga, Spa" },
  { value: "other",           label: "Sonstiges",               desc: "Labor, Food-Marke, App" },
];

const PILLAR_OPTIONS = [
  { value: "recover", label: "Recover" },
  { value: "move",    label: "Move"    },
  { value: "fuel",    label: "Fuel"    },
  { value: "mind",    label: "Mind"    },
];

const STEP_LABELS = [
  "Partnertyp",
  "Unternehmensdaten",
  "Angebot & Services",
  "Fotos & Branding",
  "Dokumente",
  "Bestätigung",
];

const DAY_LABELS     = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const DAY_LABELS_LONG = ["Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag","Sonntag"];

const REQUIRED_DOCS_BY_TYPE: Record<string, { key: string; label: string }[]> = {
  lab:              [{ key: "cert", label: "Laborzertifizierung / Akkreditierungsnachweis" }, { key: "reg", label: "Gewerbeanmeldung" }],
  physiotherapist:  [{ key: "cert", label: "Berufserlaubnis / Approbationsurkunde" },          { key: "reg", label: "Gewerbeanmeldung" }],
  sports_medicine:  [{ key: "cert", label: "Arztlizenz / Facharzttitel" },                      { key: "reg", label: "Gewerbeanmeldung" }],
  dietitian:        [{ key: "cert", label: "Berufsqualifikation (staatlich anerkannt)" },       { key: "reg", label: "Gewerbeanmeldung" }],
  supplement_brand: [{ key: "prod", label: "Produktdokument / Analysezertifikat" },             { key: "reg", label: "Gewerbeanmeldung" }],
  food_brand:       [{ key: "prod", label: "Lebensmittelkennzeichnung / Nährwertdeklaration" }, { key: "reg", label: "Gewerbeanmeldung" }],
  gym:              [{ key: "reg", label: "Gewerbeanmeldung" }],
  run_club:         [{ key: "reg", label: "Vereinsregisterauszug oder Gewerbeanmeldung" }],
  yoga_studio:      [{ key: "reg", label: "Gewerbeanmeldung" }],
  recovery_studio:  [{ key: "reg", label: "Gewerbeanmeldung" }],
  coach:            [{ key: "cert", label: "Coachinglizenz oder Qualifikationsnachweis" }],
  meditation_app:   [{ key: "reg", label: "Gewerbeanmeldung" }],
};

const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

// ─── Types ──────────────────────────────────────────────────────────────────

interface UploadedDoc { name: string; url: string; fileName: string }
interface ServiceItem { id: string; name: string; description: string; durationMin: string; priceEur: string }
interface OpeningHourDay { dayOfWeek: number; openTime: string; closeTime: string }

interface FormData {
  // Step 1
  partnerType: string;
  // Step 2
  companyName: string;
  legalEntityName: string;
  contactPerson: string;
  email: string;
  phone: string;
  website: string;
  instagram: string;
  country: string;
  city: string;
  address: string;
  foundingYear: string;
  employeeCount: string;
  taxId: string;
  // Step 3
  offerDescription: string;
  targetAudience: string;
  supportedPillars: string[];
  services: ServiceItem[];
  openingHours: OpeningHourDay[];
  // Step 4
  heroImageUrl: string;
  galleryUrls: string[];
  publicBio: string;
  // Step 5
  uploadedDocs: UploadedDoc[];
  // Step 6
  complianceAccepted: boolean;
  termsAccepted: boolean;
}

const EMPTY_FORM: FormData = {
  partnerType: "",
  companyName: "", legalEntityName: "", contactPerson: "", email: "",
  phone: "", website: "", instagram: "",
  country: "Deutschland", city: "", address: "",
  foundingYear: "", employeeCount: "", taxId: "",
  offerDescription: "", targetAudience: "", supportedPillars: [],
  services: [], openingHours: [],
  heroImageUrl: "", galleryUrls: [], publicBio: "",
  uploadedDocs: [],
  complianceAccepted: false, termsAccepted: false,
};

// ─── Step progress bar ──────────────────────────────────────────────────────

function StepBar({ current }: { current: number }) {
  return (
    <div className="mb-8">
      <div className="flex items-center gap-1 mb-2">
        {STEP_LABELS.map((label, i) => {
          const step = i + 1;
          const active = step === current;
          const done   = step < current;
          return (
            <div key={step} className="flex items-center flex-1 last:flex-none">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 border transition-colors ${done ? "bg-black text-white border-black" : active ? "bg-white text-black border-black" : "bg-white text-gray-400 border-gray-200"}`}>
                {done ? "✓" : step}
              </div>
              {i < STEP_LABELS.length - 1 && (
                <div className={`flex-1 h-px mx-1 ${done ? "bg-black" : "bg-gray-200"}`} />
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-gray-500 mt-1">
        Schritt {current} von {TOTAL_STEPS} — {STEP_LABELS[current - 1]}
      </p>
    </div>
  );
}

// ─── Step 1: Partner type ────────────────────────────────────────────────────

function Step1({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Welchen Partnertyp repräsentierst du?</h2>
        <p className="text-sm text-gray-500">Wähle die Kategorie, die am besten zu deinem Unternehmen passt.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {PARTNER_TYPES.map((pt) => {
          const active = form.partnerType === pt.value;
          return (
            <button key={pt.value} type="button" onClick={() => setForm({ ...form, partnerType: pt.value })}
              className={`flex items-start gap-4 px-4 py-4 rounded-xl border text-left transition-colors ${active ? "border-black bg-black text-white" : "border-gray-200 bg-white text-gray-800 hover:border-gray-400"}`}>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm">{pt.label}</div>
                <div className={`text-xs mt-0.5 ${active ? "text-white/70" : "text-gray-400"}`}>{pt.desc}</div>
              </div>
              {active && <span className="shrink-0 mt-0.5">✓</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Step 2: Unternehmensdaten ───────────────────────────────────────────────

function Step2({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  const f = (k: keyof FormData, v: string) => setForm({ ...form, [k]: v });
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Unternehmensdaten</h2>
        <p className="text-sm text-gray-500">Allgemeine Informationen zu deinem Unternehmen und Standort.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2 space-y-1">
          <Label>Firmenname *</Label>
          <Input value={form.companyName} onChange={(e) => f("companyName", e.target.value)} placeholder="z. B. Prime Fitness GmbH" />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <Label>Rechtlicher Name (falls abweichend)</Label>
          <Input value={form.legalEntityName} onChange={(e) => f("legalEntityName", e.target.value)} placeholder="Handelsregisterbezeichnung" />
        </div>
        <div className="space-y-1">
          <Label>Ansprechpartner *</Label>
          <Input value={form.contactPerson} onChange={(e) => f("contactPerson", e.target.value)} placeholder="Vor- und Nachname" />
        </div>
        <div className="space-y-1">
          <Label>E-Mail *</Label>
          <Input type="email" value={form.email} onChange={(e) => f("email", e.target.value)} placeholder="partner@unternehmen.de" />
        </div>
        <div className="space-y-1">
          <Label>Telefon</Label>
          <Input value={form.phone} onChange={(e) => f("phone", e.target.value)} placeholder="+49 89 12345678" />
        </div>
        <div className="space-y-1">
          <Label>Website</Label>
          <Input value={form.website} onChange={(e) => f("website", e.target.value)} placeholder="https://www.unternehmen.de" />
        </div>
        <div className="space-y-1">
          <Label>Instagram</Label>
          <Input value={form.instagram} onChange={(e) => f("instagram", e.target.value)} placeholder="@username" />
        </div>
        <div className="space-y-1">
          <Label>Gründungsjahr</Label>
          <Input value={form.foundingYear} onChange={(e) => f("foundingYear", e.target.value)} placeholder="z. B. 2018" maxLength={4} />
        </div>
        <div className="space-y-1">
          <Label>Land *</Label>
          <Input value={form.country} onChange={(e) => f("country", e.target.value)} placeholder="Deutschland" />
        </div>
        <div className="space-y-1">
          <Label>Stadt *</Label>
          <Input value={form.city} onChange={(e) => f("city", e.target.value)} placeholder="München" />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <Label>Adresse</Label>
          <Input value={form.address} onChange={(e) => f("address", e.target.value)} placeholder="Musterstraße 1, 80331 München" />
        </div>
        <div className="space-y-1">
          <Label>Anzahl Mitarbeiter</Label>
          <Input value={form.employeeCount} onChange={(e) => f("employeeCount", e.target.value)} placeholder="z. B. 12" />
        </div>
        <div className="space-y-1">
          <Label>Steuer-ID / USt-IdNr.</Label>
          <Input value={form.taxId} onChange={(e) => f("taxId", e.target.value)} placeholder="DE 123 456 789" />
        </div>
      </div>
    </div>
  );
}

// ─── Step 3: Angebot & Services ──────────────────────────────────────────────

function ServiceRow({
  service, onChange, onRemove,
}: { service: ServiceItem; onChange: (s: ServiceItem) => void; onRemove: () => void }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-3 space-y-2">
      <div className="flex items-start gap-2">
        <Input placeholder="Name des Angebots *" value={service.name}
          onChange={(e) => onChange({ ...service, name: e.target.value })} className="flex-1 h-8 text-sm" />
        <button type="button" onClick={onRemove} className="text-gray-400 hover:text-gray-700 mt-1 shrink-0">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <Input placeholder="Kurze Beschreibung (optional)" value={service.description}
        onChange={(e) => onChange({ ...service, description: e.target.value })} className="h-8 text-sm" />
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Clock className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
          <Input type="number" placeholder="Dauer (Min.)" value={service.durationMin}
            onChange={(e) => onChange({ ...service, durationMin: e.target.value })} className="h-8 text-sm pl-7" min={0} />
        </div>
        <div className="relative flex-1">
          <Euro className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
          <Input type="number" placeholder="Preis (€)" value={service.priceEur}
            onChange={(e) => onChange({ ...service, priceEur: e.target.value })} className="h-8 text-sm pl-7" min={0} />
        </div>
      </div>
    </div>
  );
}

function OpeningHoursEditor({ value, onChange }: { value: OpeningHourDay[]; onChange: (v: OpeningHourDay[]) => void }) {
  const toggle = (day: number) => {
    if (value.find((w) => w.dayOfWeek === day)) {
      onChange(value.filter((w) => w.dayOfWeek !== day));
    } else {
      onChange([...value, { dayOfWeek: day, openTime: "08:00", closeTime: "18:00" }].sort((a, b) => a.dayOfWeek - b.dayOfWeek));
    }
  };
  const update = (day: number, field: "openTime" | "closeTime", val: string) => {
    onChange(value.map((w) => w.dayOfWeek === day ? { ...w, [field]: val } : w));
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5 flex-wrap">
        {DAY_LABELS.map((label, idx) => {
          const active = value.some((w) => w.dayOfWeek === idx);
          return (
            <button key={idx} type="button" onClick={() => toggle(idx)}
              className={`w-9 h-9 rounded-lg text-xs font-semibold border transition-colors ${active ? "bg-black text-white border-black" : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"}`}>
              {label}
            </button>
          );
        })}
      </div>
      {value.length > 0 && (
        <div className="space-y-2">
          {value.map((w) => (
            <div key={w.dayOfWeek} className="flex items-center gap-2 text-sm">
              <span className="w-20 text-gray-600 font-medium shrink-0">{DAY_LABELS_LONG[w.dayOfWeek]}</span>
              <Input type="time" value={w.openTime} onChange={(e) => update(w.dayOfWeek, "openTime", e.target.value)} className="h-7 w-28 text-xs" />
              <span className="text-gray-400">–</span>
              <Input type="time" value={w.closeTime} onChange={(e) => update(w.dayOfWeek, "closeTime", e.target.value)} className="h-7 w-28 text-xs" />
            </div>
          ))}
        </div>
      )}
      {value.length === 0 && <p className="text-xs text-gray-400">Wähle Wochentage, an denen du verfügbar bist.</p>}
    </div>
  );
}

function Step3({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  const f = (k: keyof FormData, v: string) => setForm({ ...form, [k]: v });
  const togglePillar = (p: string) => {
    const next = form.supportedPillars.includes(p) ? form.supportedPillars.filter((x) => x !== p) : [...form.supportedPillars, p];
    setForm({ ...form, supportedPillars: next });
  };
  const addService = () => setForm({ ...form, services: [...form.services, { id: crypto.randomUUID(), name: "", description: "", durationMin: "", priceEur: "" }] });
  const updateService = (idx: number, s: ServiceItem) => setForm({ ...form, services: form.services.map((x, i) => i === idx ? s : x) });
  const removeService = (idx: number) => setForm({ ...form, services: form.services.filter((_, i) => i !== idx) });

  return (
    <div className="space-y-7">
      <div>
        <h2 className="text-xl font-semibold mb-1">Angebot & Services</h2>
        <p className="text-sm text-gray-500">Beschreibe dein Angebot und liste deine Services auf.</p>
      </div>

      <div className="space-y-1">
        <Label>Angebotsbeschreibung *</Label>
        <Textarea value={form.offerDescription} onChange={(e) => f("offerDescription", e.target.value)}
          rows={4} placeholder="Beschreibe dein Angebot für FoodLoop-Nutzer (min. 20 Zeichen) …" />
        <p className="text-xs text-gray-400 text-right">{form.offerDescription.length} / 2000</p>
      </div>

      <div className="space-y-1">
        <Label>Zielgruppe</Label>
        <Textarea value={form.targetAudience} onChange={(e) => f("targetAudience", e.target.value)}
          rows={2} placeholder="z. B. Aktive 25–45 mit Fokus auf Regeneration und Leistung" />
      </div>

      <div className="space-y-2">
        <Label>Unterstützte Gesundheitsbereiche</Label>
        <div className="flex flex-wrap gap-2">
          {PILLAR_OPTIONS.map((p) => (
            <button key={p.value} type="button" onClick={() => togglePillar(p.value)}
              className={`px-4 py-2 rounded-full border text-sm font-medium transition-colors ${form.supportedPillars.includes(p.value) ? "bg-black text-white border-black" : "bg-white text-gray-700 border-gray-200 hover:border-gray-400"}`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <Label>Services / Angebote</Label>
        {form.services.map((s, idx) => (
          <ServiceRow key={s.id} service={s} onChange={(updated) => updateService(idx, updated)} onRemove={() => removeService(idx)} />
        ))}
        <button type="button" onClick={addService}
          className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-gray-300 text-sm text-gray-600 hover:border-gray-500 hover:bg-gray-50 transition-colors">
          <Plus className="h-4 w-4" /> Service hinzufügen
        </button>
      </div>

      <div className="space-y-3">
        <Label>Öffnungszeiten / Verfügbarkeit</Label>
        <OpeningHoursEditor value={form.openingHours} onChange={(v) => setForm({ ...form, openingHours: v })} />
      </div>
    </div>
  );
}

// ─── Step 4: Fotos & Branding ────────────────────────────────────────────────

function useImageUpload(onSuccess: (url: string) => void) {
  const { uploadFile, isUploading, progress } = useUpload({
    onSuccess: (res) => onSuccess(`/api/storage${res.objectPath}`),
  });
  const handleFile = useCallback((file: File) => {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return;
    void uploadFile(file);
  }, [uploadFile]);
  return { handleFile, isUploading, progress };
}

function ImageUploadBtn({ label, onFile, isUploading, progress }: {
  label: string; onFile: (f: File) => void; isUploading: boolean; progress: number;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept={ACCEPTED_IMAGE_TYPES.join(",")} className="sr-only"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) { onFile(f); e.target.value = ""; } }} />
      <button type="button" onClick={() => ref.current?.click()} disabled={isUploading}
        className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-gray-300 text-sm text-gray-600 hover:border-gray-500 hover:bg-gray-50 transition-colors disabled:opacity-50">
        {isUploading ? (
          <><span className="h-3.5 w-3.5 rounded-full border-2 border-gray-400 border-t-black animate-spin shrink-0" />{progress > 0 ? `${progress}%` : "Lädt …"}</>
        ) : (
          <><Upload className="h-3.5 w-3.5 shrink-0" />{label}</>
        )}
      </button>
    </>
  );
}

function ProfilePreview({ form }: { form: FormData }) {
  const typLabel = PARTNER_TYPES.find((p) => p.value === form.partnerType)?.label ?? "Partner";
  return (
    <div className="rounded-2xl border-2 border-gray-100 bg-gray-50 p-4 space-y-3">
      <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1">App-Vorschau</p>
      <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-soft">
        {form.heroImageUrl ? (
          <img src={form.heroImageUrl} alt="Hero" className="w-full h-28 object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
        ) : (
          <div className="w-full h-28 bg-gray-100 flex items-center justify-center">
            <ImageIcon className="h-8 w-8 text-gray-300" />
          </div>
        )}
        <div className="p-3">
          <div className="font-semibold text-sm truncate">{form.companyName || "Dein Firmenname"}</div>
          <div className="text-xs text-gray-500 mt-0.5">{typLabel} · {form.city || "Deine Stadt"}</div>
          {form.publicBio && <p className="text-xs text-gray-600 mt-2 line-clamp-2">{form.publicBio}</p>}
          {form.services.filter(s => s.name).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {form.services.filter(s => s.name).slice(0, 3).map((s) => (
                <span key={s.id} className="text-xs bg-gray-100 rounded px-2 py-0.5 text-gray-700">{s.name}</span>
              ))}
            </div>
          )}
        </div>
      </div>
      {form.galleryUrls.length > 0 && (
        <div className="grid grid-cols-3 gap-1">
          {form.galleryUrls.slice(0, 3).map((url, i) => (
            <img key={i} src={url} alt="" className="w-full h-16 object-cover rounded-lg" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
          ))}
        </div>
      )}
    </div>
  );
}

function Step4({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  const { handleFile: handleHero, isUploading: heroUploading, progress: heroProgress } = useImageUpload((url) => setForm({ ...form, heroImageUrl: url }));
  const { handleFile: handleGallery, isUploading: galleryUploading, progress: galleryProgress } = useImageUpload((url) => setForm({ ...form, galleryUrls: [...form.galleryUrls.slice(0, 5), url] }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Fotos & Branding</h2>
        <p className="text-sm text-gray-500">Lade Fotos hoch und beschreibe dein Profil — so erscheinst du in der App.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_220px] gap-6">
        <div className="space-y-5">
          {/* Hero image */}
          <div className="space-y-2">
            <Label>Hero-Bild</Label>
            <div className="flex items-center gap-3">
              {form.heroImageUrl ? (
                <div className="relative shrink-0 group">
                  <img src={form.heroImageUrl} alt="" className="h-16 w-24 rounded-xl object-cover border border-gray-100"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                  <button type="button" onClick={() => setForm({ ...form, heroImageUrl: "" })}
                    className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-black text-white flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity">×</button>
                </div>
              ) : (
                <div className="h-16 w-24 rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-center shrink-0">
                  <ImageIcon className="h-5 w-5 text-gray-300" />
                </div>
              )}
              <div className="space-y-1.5 flex-1">
                <ImageUploadBtn label="Hero hochladen" onFile={handleHero} isUploading={heroUploading} progress={heroProgress} />
                <Input placeholder="Oder URL einfügen" value={form.heroImageUrl} onChange={(e) => setForm({ ...form, heroImageUrl: e.target.value })} className="text-xs h-7" />
              </div>
            </div>
          </div>

          {/* Gallery */}
          <div className="space-y-2">
            <Label>Galerie (max. 6 Fotos)</Label>
            {form.galleryUrls.length > 0 && (
              <div className="grid grid-cols-3 gap-2 mb-2">
                {form.galleryUrls.map((url, idx) => (
                  <div key={idx} className="relative group">
                    <img src={url} alt="" className="w-full h-16 rounded-lg object-cover border border-gray-100"
                      onError={(e) => { (e.target as HTMLImageElement).parentElement!.style.display = "none"; }} />
                    <button type="button" onClick={() => setForm({ ...form, galleryUrls: form.galleryUrls.filter((_, i) => i !== idx) })}
                      className="absolute top-1 right-1 h-5 w-5 rounded-full bg-black/60 text-white flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity">×</button>
                  </div>
                ))}
              </div>
            )}
            {form.galleryUrls.length < 6 && (
              <ImageUploadBtn label={`Foto hinzufügen (${form.galleryUrls.length}/6)`} onFile={handleGallery} isUploading={galleryUploading} progress={galleryProgress} />
            )}
          </div>

          {/* Bio */}
          <div className="space-y-1">
            <Label>Beschreibung (max. 500 Zeichen)</Label>
            <Textarea value={form.publicBio} onChange={(e) => setForm({ ...form, publicBio: e.target.value.slice(0, 500) })}
              rows={3} placeholder="Was erwartet FoodLoop-Nutzer bei dir? …" className="resize-none" />
            <div className="text-right text-xs text-gray-400">{form.publicBio.length} / 500</div>
          </div>
        </div>

        {/* Live preview */}
        <ProfilePreview form={form} />
      </div>
    </div>
  );
}

// ─── Step 5: Documents ───────────────────────────────────────────────────────

interface FileUploadSlotProps { label: string; hint?: string; uploaded: UploadedDoc | null; onUploaded: (d: UploadedDoc) => void; onRemove: () => void }

function FileUploadSlot({ label, hint, uploaded, onUploaded, onRemove }: FileUploadSlotProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading, progress, error } = useUpload({
    onSuccess: (res) => onUploaded({ name: label, url: `/api/storage${res.objectPath}`, fileName: res.objectPath.split("/").pop() ?? res.objectPath }),
  });
  return (
    <div className="p-4 border border-gray-200 rounded-lg space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-gray-800">{label}</p>
          {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
        </div>
        {uploaded && <button type="button" onClick={onRemove} className="text-xs text-gray-400 hover:text-gray-700 shrink-0">Entfernen</button>}
      </div>
      {uploaded ? (
        <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 rounded border border-gray-200 text-sm">
          <FileText className="h-4 w-4 text-gray-500 shrink-0" />
          <span className="flex-1 truncate text-gray-700">{uploaded.fileName}</span>
          <span className="text-xs font-medium shrink-0">✓ Hochgeladen</span>
        </div>
      ) : isUploading ? (
        <div className="space-y-1.5">
          <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
            <div className="bg-black h-1.5 rounded-full transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-xs text-gray-500">Wird hochgeladen … {progress}%</p>
        </div>
      ) : (
        <div>
          <input ref={inputRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp"
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) { await uploadFile(f); if (inputRef.current) inputRef.current.value = ""; } }}
            className="hidden" id={`upload-${label.replace(/\s+/g, "-")}`} />
          <label htmlFor={`upload-${label.replace(/\s+/g, "-")}`}
            className="flex items-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-gray-500 hover:bg-gray-50 transition-colors text-sm text-gray-600">
            <span>⬆</span><span>PDF oder Bild auswählen</span>
          </label>
          {error && <p className="text-xs text-neutral-900 font-medium mt-1">{error.message}</p>}
        </div>
      )}
    </div>
  );
}

function Step5({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  const required = REQUIRED_DOCS_BY_TYPE[form.partnerType] ?? [];
  const upsert = (key: string, label: string, doc: UploadedDoc) => {
    setForm({ ...form, uploadedDocs: [...form.uploadedDocs.filter((d) => d.name !== label), { ...doc, name: label }] });
  };
  const remove = (label: string) => setForm({ ...form, uploadedDocs: form.uploadedDocs.filter((d) => d.name !== label) });
  const get = (label: string) => form.uploadedDocs.find((d) => d.name === label) ?? null;

  const genericSlots = [
    { key: "doc1", label: "Dokument 1", hint: "z. B. Gewerbeanmeldung, Zertifikat, Produktdokument" },
    { key: "doc2", label: "Dokument 2", hint: "Weitere optionale Unterlage" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Dokumente & Nachweise</h2>
        <p className="text-sm text-gray-500">Lade die erforderlichen Unterlagen hoch (PDF oder Bild, max. 20 MB).</p>
      </div>
      {required.length > 0 && (
        <div className="px-4 py-3 bg-gray-50 rounded-lg border border-gray-200 text-sm text-gray-700">
          <p className="font-medium mb-1">Für diesen Partnertyp erforderlich:</p>
          <ul className="list-disc list-inside space-y-0.5 text-gray-500">
            {required.map((r) => <li key={r.key}>{r.label}</li>)}
          </ul>
        </div>
      )}
      <div className="space-y-4">
        {(required.length > 0 ? required : genericSlots).map((r) => (
          <FileUploadSlot key={r.key} label={r.label} hint={"hint" in r ? (r as { hint?: string }).hint : undefined}
            uploaded={get(r.label)} onUploaded={(d) => upsert(r.key, r.label, d)} onRemove={() => remove(r.label)} />
        ))}
      </div>
      <p className="text-xs text-gray-400">Akzeptierte Formate: PDF, JPG, PNG, WEBP. Nur intern verwendet.</p>
    </div>
  );
}

// ─── Step 6: Bestätigung + Clerk Auth ───────────────────────────────────────

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 px-4 py-3">
      <span className="text-gray-500 shrink-0">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

function Step6({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  const { isSignedIn, isLoaded, user } = useUser();
  const [authTab, setAuthTab] = useState<"signup" | "signin">("signup");
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

  const typLabel = PARTNER_TYPES.find((p) => p.value === form.partnerType)?.label ?? form.partnerType;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Bestätigung & Konto</h2>
        <p className="text-sm text-gray-500">Überprüfe deine Angaben und melde dich an, um die Bewerbung einzureichen.</p>
      </div>

      {/* Review summary */}
      <div className="rounded-lg border border-gray-200 divide-y divide-gray-100 text-sm">
        <ReviewRow label="Partnertyp" value={typLabel} />
        <ReviewRow label="Firmenname" value={form.companyName || "—"} />
        <ReviewRow label="Ansprechpartner" value={form.contactPerson || "—"} />
        <ReviewRow label="E-Mail" value={form.email || "—"} />
        {form.city && <ReviewRow label="Stadt" value={`${form.city}, ${form.country}`} />}
        <ReviewRow label="Gesundheitsbereiche" value={form.supportedPillars.length > 0 ? form.supportedPillars.join(", ") : "—"} />
        <ReviewRow label="Services" value={form.services.filter(s => s.name).length > 0 ? `${form.services.filter(s => s.name).length} Service(s)` : "—"} />
        <ReviewRow label="Dokumente" value={form.uploadedDocs.length > 0 ? `${form.uploadedDocs.length} Datei(en)` : "Keine"} />
      </div>

      {/* Compliance checkboxes */}
      <div className="space-y-4">
        <label className="flex items-start gap-3 cursor-pointer">
          <Checkbox checked={form.complianceAccepted} onCheckedChange={(v) => setForm({ ...form, complianceAccepted: !!v })} className="mt-0.5" />
          <span className="text-sm text-gray-700">
            Ich bestätige, dass alle Angaben korrekt und vollständig sind und das Unternehmen die{" "}
            <a href="/partner-guidelines" className="underline" target="_blank">FoodLoop-Partnerrichtlinien</a> einhält. *
          </span>
        </label>
        <label className="flex items-start gap-3 cursor-pointer">
          <Checkbox checked={form.termsAccepted} onCheckedChange={(v) => setForm({ ...form, termsAccepted: !!v })} className="mt-0.5" />
          <span className="text-sm text-gray-700">
            Ich akzeptiere die{" "}
            <a href="/terms" className="underline" target="_blank">Allgemeinen Geschäftsbedingungen</a>{" "}
            und die{" "}
            <a href="/privacy" className="underline" target="_blank">Datenschutzerklärung</a> von FoodLoop. *
          </span>
        </label>
      </div>

      {/* Auth section */}
      {isLoaded && !isSignedIn && (
        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5 space-y-4">
          <div>
            <p className="text-sm font-semibold text-gray-800">Konto erforderlich</p>
            <p className="text-xs text-gray-500 mt-0.5">
              Um die Bewerbung einzureichen, benötigst du ein FoodLoop Partner-Konto.
            </p>
          </div>
          {/* Tab switcher */}
          <div className="flex rounded-lg border border-gray-200 bg-white overflow-hidden text-sm font-medium">
            <button type="button" onClick={() => setAuthTab("signup")}
              className={`flex-1 py-2 transition-colors ${authTab === "signup" ? "bg-black text-white" : "text-gray-500 hover:text-gray-800"}`}>
              Registrieren
            </button>
            <button type="button" onClick={() => setAuthTab("signin")}
              className={`flex-1 py-2 transition-colors ${authTab === "signin" ? "bg-black text-white" : "text-gray-500 hover:text-gray-800"}`}>
              Bereits registriert
            </button>
          </div>
          {authTab === "signup" ? (
            <SignUp routing="hash" signInUrl={`${basePath}/sign-in`} />
          ) : (
            <SignIn routing="hash" signUpUrl={`${basePath}/sign-up`} />
          )}
        </div>
      )}

      {isLoaded && isSignedIn && (
        <div className="flex items-center gap-2 px-4 py-3 bg-gray-50 rounded-lg border border-gray-200 text-sm">
          <span className="text-neutral-900">✓</span>
          <span className="text-gray-700">
            Angemeldet als <strong>{user?.primaryEmailAddress?.emailAddress}</strong>
          </span>
        </div>
      )}
    </div>
  );
}

// ─── Validation ─────────────────────────────────────────────────────────────

function validateStep(step: number, form: FormData, isSignedIn: boolean | undefined | null): string | null {
  if (step === 1 && !form.partnerType) return "Bitte wähle einen Partnertyp aus.";
  if (step === 2) {
    if (form.companyName.length < 2)   return "Firmenname zu kurz (min. 2 Zeichen).";
    if (form.contactPerson.length < 2) return "Ansprechpartner erforderlich.";
    if (!form.email.includes("@"))     return "Ungültige E-Mail-Adresse.";
    if (form.city.length < 2)          return "Stadt erforderlich.";
  }
  if (step === 3 && form.offerDescription.length < 20) return "Angebotsbeschreibung zu kurz (min. 20 Zeichen).";
  if (step === 5) {
    const required = REQUIRED_DOCS_BY_TYPE[form.partnerType] ?? [];
    if (required.length > 0) {
      const missing = required.filter((r) => !form.uploadedDocs.some((d) => d.name === r.label && d.url));
      if (missing.length > 0) return `Bitte lade folgende Dokumente hoch: ${missing.map((m) => m.label).join(", ")}.`;
    }
  }
  if (step === 6) {
    if (!form.complianceAccepted) return "Bitte bestätige die Compliance-Erklärung.";
    if (!form.termsAccepted)      return "Bitte akzeptiere die AGB.";
    if (!isSignedIn)              return "Bitte melde dich an oder erstelle ein Konto, um die Bewerbung einzureichen.";
  }
  return null;
}

// ─── Main page ──────────────────────────────────────────────────────────────

export default function PartnerApplyPage() {
  const [, setLocation] = useLocation();
  const [step, setStep]   = useState(1);
  const [form, setForm]   = useState<FormData>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const { isSignedIn } = useUser();

  const submitMutation = useSubmitPartnerApplication({
    mutation: {
      onSuccess: (data) => { setLocation(`/partner/status?id=${data.id}`); },
      onError: (err) => {
        setError(err instanceof Error ? err.message : "Fehler beim Einreichen. Bitte erneut versuchen.");
      },
    },
  });

  const next = () => {
    const err = validateStep(step, form, isSignedIn);
    if (err) { setError(err); return; }
    setError(null);
    setStep((s) => Math.min(s + 1, TOTAL_STEPS));
  };

  const back = () => { setError(null); setStep((s) => Math.max(s - 1, 1)); };

  const submit = () => {
    const err = validateStep(step, form, isSignedIn);
    if (err) { setError(err); return; }
    setError(null);
    submitMutation.mutate({
      data: {
        partnerType: form.partnerType as Parameters<typeof submitMutation.mutate>[0]["data"]["partnerType"],
        companyName: form.companyName,
        legalEntityName: form.legalEntityName || undefined,
        contactPerson: form.contactPerson,
        email: form.email,
        phone: form.phone || undefined,
        website: form.website || undefined,
        instagram: form.instagram || undefined,
        country: form.country,
        city: form.city,
        address: form.address || undefined,
        offerDescription: form.offerDescription,
        targetAudience: form.targetAudience || undefined,
        supportedPillars: form.supportedPillars as Parameters<typeof submitMutation.mutate>[0]["data"]["supportedPillars"],
        documents: form.uploadedDocs.length > 0 ? form.uploadedDocs.map((d) => ({ name: d.name, url: d.url })) : undefined,
        complianceAccepted: form.complianceAccepted as true,
        termsAccepted: form.termsAccepted as true,
        publicBio: form.publicBio || undefined,
        logoUrl: form.heroImageUrl || undefined,
        photoUrls: form.galleryUrls.length > 0 ? form.galleryUrls : undefined,
        services: form.services.filter((s) => s.name.trim()).map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description || null,
          durationMin: s.durationMin ? parseInt(s.durationMin, 10) : null,
          priceEur: s.priceEur ? parseFloat(s.priceEur) : null,
        })),
        availability: form.openingHours.map((h) => ({
          dayOfWeek: h.dayOfWeek,
          openTime: h.openTime,
          closeTime: h.closeTime,
        })),
      },
    });
  };

  const isLastStep = step === TOTAL_STEPS;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="mb-8">
          <p className="text-xs font-semibold tracking-widest text-gray-400 uppercase mb-2">FoodLoop Partner-Netzwerk</p>
          <h1 className="text-3xl font-bold tracking-tight">Partner werden</h1>
          <p className="text-gray-500 mt-2">Bewirb dich jetzt — unser Team prüft deine Unterlagen innerhalb von 3–5 Werktagen.</p>
        </div>

        <StepBar current={step} />

        <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-soft">
          {step === 1 && <Step1 form={form} setForm={setForm} />}
          {step === 2 && <Step2 form={form} setForm={setForm} />}
          {step === 3 && <Step3 form={form} setForm={setForm} />}
          {step === 4 && <Step4 form={form} setForm={setForm} />}
          {step === 5 && <Step5 form={form} setForm={setForm} />}
          {step === 6 && <Step6 form={form} setForm={setForm} />}

          {error && (
            <div className="mt-4 px-4 py-3 bg-gray-100 rounded-lg text-sm text-gray-800 border border-gray-200">{error}</div>
          )}

          <div className="flex justify-between mt-8 pt-6 border-t border-gray-100">
            <Button variant="outline" onClick={back} disabled={step === 1} className="w-28">Zurück</Button>
            {isLastStep ? (
              <Button
                onClick={submit}
                disabled={submitMutation.isPending || !isSignedIn}
                className="bg-black text-white hover:bg-gray-800 min-w-36"
              >
                {submitMutation.isPending ? "Wird eingereicht …" : "Bewerbung einreichen"}
              </Button>
            ) : (
              <Button onClick={next} className="bg-black text-white hover:bg-gray-800 w-28">Weiter</Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
