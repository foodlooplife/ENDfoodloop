import { useState, useRef } from "react";
import { useLocation } from "wouter";
import { useSubmitPartnerApplication } from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// ─── Constants ─────────────────────────────────────────────────────────────

const TOTAL_STEPS = 6;

const PARTNER_TYPES = [
  { value: "gym", label: "Fitnessstudio / Gym" },
  { value: "run_club", label: "Run Club" },
  { value: "yoga_studio", label: "Yoga-Studio" },
  { value: "supplement_brand", label: "Supplement-Marke" },
  { value: "food_brand", label: "Food-Marke" },
  { value: "recovery_studio", label: "Recovery-Studio" },
  { value: "lab", label: "Labor / Diagnostik" },
  { value: "physiotherapist", label: "Physiotherapie" },
  { value: "sports_medicine", label: "Sportmedizin" },
  { value: "dietitian", label: "Ernährungsberatung" },
  { value: "coach", label: "Personal Coach" },
  { value: "meditation_app", label: "Meditation / Mental Health" },
  { value: "other", label: "Sonstiges" },
];

const PILLAR_OPTIONS = [
  { value: "recover", label: "Recover" },
  { value: "move", label: "Move" },
  { value: "fuel", label: "Fuel" },
  { value: "mind", label: "Mind" },
];

const STEP_LABELS = [
  "Partnertyp",
  "Unternehmensinfo",
  "Standort",
  "Angebot",
  "Dokumente",
  "Überprüfung",
];

// Required documents per partner type (matches server-side logic)
const REQUIRED_DOCS_BY_TYPE: Record<string, { key: string; label: string }[]> = {
  lab: [
    { key: "certification", label: "Laborzertifizierung oder Akkreditierungsnachweis" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  physiotherapist: [
    { key: "certification", label: "Berufserlaubnis / Approbationsurkunde" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  sports_medicine: [
    { key: "certification", label: "Arztlizenz / Facharzttitel" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  dietitian: [
    { key: "certification", label: "Berufsqualifikation (staatlich anerkannte Diätassistenz o. ä.)" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  supplement_brand: [
    { key: "product_document", label: "Produktdokument (Sicherheitsdatenblatt oder Analysezertifikat)" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  food_brand: [
    { key: "product_document", label: "Produktdokument (Lebensmittelkennzeichnung oder Nährwertdeklaration)" },
    { key: "business_registration", label: "Gewerbeanmeldung" },
  ],
  gym: [{ key: "business_registration", label: "Gewerbeanmeldung" }],
  run_club: [{ key: "business_registration", label: "Vereinsregisterauszug oder Gewerbeanmeldung" }],
  yoga_studio: [{ key: "business_registration", label: "Gewerbeanmeldung" }],
  recovery_studio: [{ key: "business_registration", label: "Gewerbeanmeldung" }],
  coach: [{ key: "certification", label: "Coachinglizenz oder Qualifikationsnachweis" }],
  meditation_app: [{ key: "business_registration", label: "Gewerbeanmeldung" }],
};

// ─── Types ──────────────────────────────────────────────────────────────────

interface UploadedDoc {
  name: string;
  url: string;
  fileName: string;
}

interface FormData {
  partnerType: string;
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
  offerDescription: string;
  targetAudience: string;
  supportedPillars: string[];
  uploadedDocs: UploadedDoc[];
  complianceAccepted: boolean;
  termsAccepted: boolean;
}

const EMPTY_FORM: FormData = {
  partnerType: "",
  companyName: "",
  legalEntityName: "",
  contactPerson: "",
  email: "",
  phone: "",
  website: "",
  instagram: "",
  country: "Deutschland",
  city: "",
  address: "",
  offerDescription: "",
  targetAudience: "",
  supportedPillars: [],
  uploadedDocs: [],
  complianceAccepted: false,
  termsAccepted: false,
};

// ─── Step progress bar ──────────────────────────────────────────────────────

function StepBar({ current }: { current: number }) {
  return (
    <div className="mb-8">
      <div className="flex items-center gap-2 mb-2">
        {STEP_LABELS.map((label, i) => {
          const step = i + 1;
          const active = step === current;
          const done = step < current;
          return (
            <div key={step} className="flex items-center gap-2 flex-1 last:flex-none">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 border ${
                  done
                    ? "bg-black text-white border-black"
                    : active
                      ? "bg-white text-black border-black"
                      : "bg-white text-gray-400 border-gray-200"
                }`}
              >
                {done ? "✓" : step}
              </div>
              {i < STEP_LABELS.length - 1 && (
                <div
                  className={`flex-1 h-px ${done ? "bg-black" : "bg-gray-200"}`}
                />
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

// ─── Individual step components ─────────────────────────────────────────────

function Step1({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Welchen Partnertyp repräsentierst du?</h2>
        <p className="text-sm text-gray-500">
          Wähle die Kategorie, die am besten zu deinem Unternehmen passt.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {PARTNER_TYPES.map((pt) => (
          <button
            key={pt.value}
            type="button"
            onClick={() => setForm({ ...form, partnerType: pt.value })}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg border text-left text-sm font-medium transition-colors ${
              form.partnerType === pt.value
                ? "border-black bg-black text-white"
                : "border-gray-200 bg-white text-gray-800 hover:border-gray-400"
            }`}
          >
            <span className="flex-1">{pt.label}</span>
            {form.partnerType === pt.value && <span>✓</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function Step2({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  const f = (k: keyof FormData, v: string) => setForm({ ...form, [k]: v });
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Unternehmensangaben</h2>
        <p className="text-sm text-gray-500">
          Allgemeine Informationen zu deinem Unternehmen und der Kontaktperson.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2 space-y-1">
          <Label>Firmenname *</Label>
          <Input
            value={form.companyName}
            onChange={(e) => f("companyName", e.target.value)}
            placeholder="z. B. Prime Fitness GmbH"
          />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <Label>Rechtlicher Name (falls abweichend)</Label>
          <Input
            value={form.legalEntityName}
            onChange={(e) => f("legalEntityName", e.target.value)}
            placeholder="Handelsregisterbezeichnung"
          />
        </div>
        <div className="space-y-1">
          <Label>Ansprechpartner *</Label>
          <Input
            value={form.contactPerson}
            onChange={(e) => f("contactPerson", e.target.value)}
            placeholder="Vor- und Nachname"
          />
        </div>
        <div className="space-y-1">
          <Label>E-Mail *</Label>
          <Input
            type="email"
            value={form.email}
            onChange={(e) => f("email", e.target.value)}
            placeholder="partner@unternehmen.de"
          />
        </div>
        <div className="space-y-1">
          <Label>Telefon</Label>
          <Input
            value={form.phone}
            onChange={(e) => f("phone", e.target.value)}
            placeholder="+49 89 12345678"
          />
        </div>
        <div className="space-y-1">
          <Label>Website</Label>
          <Input
            value={form.website}
            onChange={(e) => f("website", e.target.value)}
            placeholder="https://www.unternehmen.de"
          />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <Label>Instagram</Label>
          <Input
            value={form.instagram}
            onChange={(e) => f("instagram", e.target.value)}
            placeholder="@username"
          />
        </div>
      </div>
    </div>
  );
}

function Step3({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  const f = (k: keyof FormData, v: string) => setForm({ ...form, [k]: v });
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Standort</h2>
        <p className="text-sm text-gray-500">
          Wo befindet sich dein Unternehmen oder dein Hauptstandort?
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label>Land *</Label>
          <Input
            value={form.country}
            onChange={(e) => f("country", e.target.value)}
            placeholder="Deutschland"
          />
        </div>
        <div className="space-y-1">
          <Label>Stadt *</Label>
          <Input
            value={form.city}
            onChange={(e) => f("city", e.target.value)}
            placeholder="München"
          />
        </div>
        <div className="sm:col-span-2 space-y-1">
          <Label>Adresse</Label>
          <Input
            value={form.address}
            onChange={(e) => f("address", e.target.value)}
            placeholder="Musterstraße 1, 80331 München"
          />
        </div>
      </div>
    </div>
  );
}

function Step4({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  const f = (k: keyof FormData, v: string) => setForm({ ...form, [k]: v });
  const togglePillar = (p: string) => {
    const next = form.supportedPillars.includes(p)
      ? form.supportedPillars.filter((x) => x !== p)
      : [...form.supportedPillars, p];
    setForm({ ...form, supportedPillars: next });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Angebot & Mehrwert</h2>
        <p className="text-sm text-gray-500">
          Beschreibe, was du FoodLoop-Nutzern anbietest und welche Gesundheitsbereiche du unterstützt.
        </p>
      </div>

      <div className="space-y-1">
        <Label>Angebotsbeschreibung *</Label>
        <Textarea
          value={form.offerDescription}
          onChange={(e) => f("offerDescription", e.target.value)}
          rows={4}
          placeholder="Beschreibe dein Angebot für FoodLoop-Nutzer (min. 20 Zeichen) …"
        />
        <p className="text-xs text-gray-400">{form.offerDescription.length} / 2000 Zeichen</p>
      </div>

      <div className="space-y-1">
        <Label>Zielgruppe</Label>
        <Textarea
          value={form.targetAudience}
          onChange={(e) => f("targetAudience", e.target.value)}
          rows={2}
          placeholder="z. B. Aktive 25–45 mit Fokus auf Regeneration und Leistung"
        />
      </div>

      <div className="space-y-2">
        <Label>Unterstützte Gesundheitsbereiche</Label>
        <div className="flex flex-wrap gap-2">
          {PILLAR_OPTIONS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => togglePillar(p.value)}
              className={`px-4 py-2 rounded-full border text-sm font-medium transition-colors ${
                form.supportedPillars.includes(p.value)
                  ? "bg-black text-white border-black"
                  : "bg-white text-gray-700 border-gray-200 hover:border-gray-400"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Single-file upload widget ───────────────────────────────────────────────

interface FileUploadSlotProps {
  label: string;
  hint?: string;
  uploaded: UploadedDoc | null;
  onUploaded: (doc: UploadedDoc) => void;
  onRemove: () => void;
}

function FileUploadSlot({ label, hint, uploaded, onUploaded, onRemove }: FileUploadSlotProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading, progress, error } = useUpload({
    onSuccess: (res) => {
      onUploaded({
        name: label,
        url: `/api/storage${res.objectPath}`,
        fileName: res.objectPath.split("/").pop() ?? res.objectPath,
      });
    },
  });

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadFile(file);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="p-4 border border-gray-200 rounded-lg space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-gray-800">{label}</p>
          {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
        </div>
        {uploaded && (
          <button
            type="button"
            onClick={onRemove}
            className="text-xs text-gray-400 hover:text-gray-700 shrink-0"
          >
            Entfernen
          </button>
        )}
      </div>

      {uploaded ? (
        <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 rounded border border-gray-200 text-sm">
          <span className="text-gray-500">📄</span>
          <span className="flex-1 truncate text-gray-700">{uploaded.fileName}</span>
          <span className="text-green-700 text-xs font-medium shrink-0">Hochgeladen ✓</span>
        </div>
      ) : isUploading ? (
        <div className="space-y-1.5">
          <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-black h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-xs text-gray-500">Wird hochgeladen … {progress}%</p>
        </div>
      ) : (
        <div>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            onChange={handleChange}
            className="hidden"
            id={`upload-${label.replace(/\s+/g, "-")}`}
          />
          <label
            htmlFor={`upload-${label.replace(/\s+/g, "-")}`}
            className="flex items-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-gray-500 hover:bg-gray-50 transition-colors text-sm text-gray-600"
          >
            <span>⬆</span>
            <span>PDF oder Bild auswählen</span>
          </label>
          {error && (
            <p className="text-xs text-red-600 mt-1">{error.message}</p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Step 5: Documents ───────────────────────────────────────────────────────

function Step5({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  const required = REQUIRED_DOCS_BY_TYPE[form.partnerType] ?? [];

  const upsertDoc = (key: string, label: string, doc: UploadedDoc) => {
    const next = form.uploadedDocs.filter((d) => d.name !== label);
    setForm({ ...form, uploadedDocs: [...next, { ...doc, name: label }] });
  };

  const removeDoc = (label: string) => {
    setForm({
      ...form,
      uploadedDocs: form.uploadedDocs.filter((d) => d.name !== label),
    });
  };

  const getUploaded = (label: string) =>
    form.uploadedDocs.find((d) => d.name === label) ?? null;

  // For types with no required docs, show 2 generic optional slots
  const genericSlots = [
    { key: "doc1", label: "Dokument 1", hint: "z. B. Gewerbeanmeldung, Zertifikat, Produktdokument" },
    { key: "doc2", label: "Dokument 2", hint: "Weitere optionale Unterlage" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Dokumente & Nachweise</h2>
        <p className="text-sm text-gray-500">
          Lade die erforderlichen Unterlagen direkt hoch (PDF oder Bild, max. 20 MB).
          Die Dateien werden sicher gespeichert und nur intern zur Bewerbungsprüfung genutzt.
        </p>
      </div>

      {required.length > 0 && (
        <div className="px-4 py-3 bg-gray-50 rounded-lg border border-gray-200 text-sm text-gray-700">
          <p className="font-medium mb-1">Für diesen Partnertyp erforderlich:</p>
          <ul className="list-disc list-inside space-y-0.5 text-gray-500">
            {required.map((r) => (
              <li key={r.key}>{r.label}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-4">
        {required.length > 0
          ? required.map((r) => (
              <FileUploadSlot
                key={r.key}
                label={r.label}
                uploaded={getUploaded(r.label)}
                onUploaded={(doc) => upsertDoc(r.key, r.label, doc)}
                onRemove={() => removeDoc(r.label)}
              />
            ))
          : genericSlots.map((s) => (
              <FileUploadSlot
                key={s.key}
                label={s.label}
                hint={s.hint}
                uploaded={getUploaded(s.label)}
                onUploaded={(doc) => upsertDoc(s.key, s.label, doc)}
                onRemove={() => removeDoc(s.label)}
              />
            ))}
      </div>

      <p className="text-xs text-gray-400">
        Akzeptierte Formate: PDF, JPG, PNG, WEBP. Dokumente werden nur intern verwendet.
      </p>
    </div>
  );
}

function Step6({ form, setForm }: { form: FormData; setForm: (f: FormData) => void }) {
  const typLabel = PARTNER_TYPES.find((p) => p.value === form.partnerType)?.label ?? form.partnerType;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">Überprüfung & Einwilligung</h2>
        <p className="text-sm text-gray-500">
          Prüfe deine Angaben und bestätige die Einwilligungen.
        </p>
      </div>

      <div className="rounded-lg border border-gray-200 divide-y divide-gray-100 text-sm">
        <Row label="Partnertyp" value={typLabel} />
        <Row label="Firmenname" value={form.companyName} />
        <Row label="Ansprechpartner" value={form.contactPerson} />
        <Row label="E-Mail" value={form.email} />
        {form.phone && <Row label="Telefon" value={form.phone} />}
        {form.website && <Row label="Website" value={form.website} />}
        <Row label="Stadt" value={`${form.city}, ${form.country}`} />
        <Row
          label="Gesundheitsbereiche"
          value={
            form.supportedPillars.length > 0
              ? form.supportedPillars.join(", ")
              : "—"
          }
        />
        <Row
          label="Dokumente"
          value={
            form.uploadedDocs.length > 0
              ? `${form.uploadedDocs.length} Datei(en) hochgeladen`
              : "Keine"
          }
        />
      </div>

      <div className="space-y-4 pt-2">
        <label className="flex items-start gap-3 cursor-pointer">
          <Checkbox
            checked={form.complianceAccepted}
            onCheckedChange={(v) => setForm({ ...form, complianceAccepted: !!v })}
            className="mt-0.5"
          />
          <span className="text-sm text-gray-700">
            Ich bestätige, dass alle Angaben korrekt und vollständig sind und dass das Unternehmen
            die{" "}
            <a href="/partner-guidelines" className="underline" target="_blank">
              FoodLoop-Partnerrichtlinien
            </a>{" "}
            einhält. *
          </span>
        </label>

        <label className="flex items-start gap-3 cursor-pointer">
          <Checkbox
            checked={form.termsAccepted}
            onCheckedChange={(v) => setForm({ ...form, termsAccepted: !!v })}
            className="mt-0.5"
          />
          <span className="text-sm text-gray-700">
            Ich akzeptiere die{" "}
            <a href="/terms" className="underline" target="_blank">
              Allgemeinen Geschäftsbedingungen
            </a>{" "}
            und die{" "}
            <a href="/privacy" className="underline" target="_blank">
              Datenschutzerklärung
            </a>{" "}
            von FoodLoop. *
          </span>
        </label>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 px-4 py-3">
      <span className="text-gray-500 shrink-0">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

// ─── Validation ─────────────────────────────────────────────────────────────

function validateStep(step: number, form: FormData): string | null {
  if (step === 1 && !form.partnerType) return "Bitte wähle einen Partnertyp aus.";
  if (step === 2) {
    if (form.companyName.length < 2) return "Firmenname zu kurz (min. 2 Zeichen).";
    if (form.contactPerson.length < 2) return "Ansprechpartner erforderlich.";
    if (!form.email.includes("@")) return "Ungültige E-Mail-Adresse.";
  }
  if (step === 3) {
    if (form.country.length < 2) return "Land erforderlich.";
    if (form.city.length < 2) return "Stadt erforderlich.";
  }
  if (step === 4 && form.offerDescription.length < 20)
    return "Angebotsbeschreibung zu kurz (min. 20 Zeichen).";
  if (step === 5) {
    const required = REQUIRED_DOCS_BY_TYPE[form.partnerType] ?? [];
    if (required.length > 0) {
      const missing = required.filter(
        (r) => !form.uploadedDocs.some((d) => d.name === r.label && d.url),
      );
      if (missing.length > 0) {
        return `Bitte lade folgende Dokumente hoch: ${missing.map((m) => m.label).join(", ")}.`;
      }
    }
  }
  if (step === 6) {
    if (!form.complianceAccepted) return "Bitte bestätige die Compliance-Erklärung.";
    if (!form.termsAccepted) return "Bitte akzeptiere die AGB.";
  }
  return null;
}

// ─── Main page ──────────────────────────────────────────────────────────────

export default function PartnerApplyPage() {
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  const submitMutation = useSubmitPartnerApplication({
    mutation: {
      onSuccess: (data) => {
        setLocation(`/partner/status?id=${data.id}`);
      },
      onError: (err) => {
        setError(
          err instanceof Error ? err.message : "Fehler beim Einreichen. Bitte erneut versuchen.",
        );
      },
    },
  });

  const next = () => {
    const err = validateStep(step, form);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((s) => Math.min(s + 1, TOTAL_STEPS));
  };

  const back = () => {
    setError(null);
    setStep((s) => Math.max(s - 1, 1));
  };

  const submit = () => {
    const err = validateStep(step, form);
    if (err) {
      setError(err);
      return;
    }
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
        documents: form.uploadedDocs.length > 0
          ? form.uploadedDocs.map((d) => ({ name: d.name, url: d.url }))
          : undefined,
        complianceAccepted: form.complianceAccepted as true,
        termsAccepted: form.termsAccepted as true,
      },
    });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-12">
        {/* Header */}
        <div className="mb-8">
          <p className="text-xs font-semibold tracking-widest text-gray-400 uppercase mb-2">
            FoodLoop Partner-Netzwerk
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Partner werden</h1>
          <p className="text-gray-500 mt-2">
            Bewirb dich jetzt — unser Team prüft deine Unterlagen innerhalb von 3–5 Werktagen.
          </p>
        </div>

        <StepBar current={step} />

        {/* Step card */}
        <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 shadow-sm">
          {step === 1 && <Step1 form={form} setForm={setForm} />}
          {step === 2 && <Step2 form={form} setForm={setForm} />}
          {step === 3 && <Step3 form={form} setForm={setForm} />}
          {step === 4 && <Step4 form={form} setForm={setForm} />}
          {step === 5 && <Step5 form={form} setForm={setForm} />}
          {step === 6 && <Step6 form={form} setForm={setForm} />}

          {error && (
            <div className="mt-4 px-4 py-3 bg-gray-100 rounded-lg text-sm text-gray-800 border border-gray-200">
              {error}
            </div>
          )}

          {/* Navigation */}
          <div className="flex justify-between mt-8 pt-6 border-t border-gray-100">
            <Button
              variant="outline"
              onClick={back}
              disabled={step === 1}
              className="w-28"
            >
              Zurück
            </Button>

            {step < TOTAL_STEPS ? (
              <Button onClick={next} className="w-28 bg-black text-white hover:bg-gray-800">
                Weiter
              </Button>
            ) : (
              <Button
                onClick={submit}
                disabled={submitMutation.isPending}
                className="px-6 bg-black text-white hover:bg-gray-800"
              >
                {submitMutation.isPending ? "Wird gesendet …" : "Bewerbung einreichen"}
              </Button>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          Mit der Einreichung erklärst du dich mit der Verarbeitung deiner Daten durch FoodLoop einverstanden.
        </p>
      </div>
    </div>
  );
}
