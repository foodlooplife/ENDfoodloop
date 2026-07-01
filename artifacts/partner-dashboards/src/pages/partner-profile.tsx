import { useState, useCallback, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { useUser } from "@clerk/react";
import {
  useGetPartnerProfile,
  useUpdatePartnerProfile,
  getGetPartnerProfileQueryKey,
  type PartnerProfile,
  type PartnerService,
  type PartnerAvailabilityWindow,
} from "@workspace/api-client-react";
import { useUpload } from "@workspace/object-storage-web";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  CheckCircle,
  Circle,
  Plus,
  Trash2,
  ImageIcon,
  Clock,
  Euro,
  ChevronRight,
  ArrowLeft,
  Upload,
  X,
  Eye,
  MapPin,
  Star,
} from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

type CompletenessItem = { label: string; key: string; ok: boolean };

type ProfileWithCompleteness = PartnerProfile & {
  completeness: { score: number; total: number; items: CompletenessItem[] };
};

// ─── Constants ───────────────────────────────────────────────────────────────

const DAY_LABELS      = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const DAY_LABELS_LONG = ["Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag","Sonntag"];

const MAX_FILE_SIZE   = 5 * 1024 * 1024;
const ACCEPTED_TYPES  = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// ─── Image upload hook ────────────────────────────────────────────────────────

function useImageUpload(onSuccess: (objectPath: string) => void) {
  const { toast } = useToast();
  const { uploadFile, isUploading, progress } = useUpload({
    onSuccess: (res) => onSuccess(`/api/storage${res.objectPath}`),
    onError: (err) => {
      toast({ title: "Upload fehlgeschlagen", description: err instanceof Error ? err.message : "Bitte erneut versuchen.", variant: "destructive" });
    },
  });

  const handleFile = useCallback((file: File) => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast({ title: "Ungültiges Format", description: "Bitte eine JPEG-, PNG-, WebP- oder GIF-Datei wählen.", variant: "destructive" });
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast({ title: "Datei zu groß", description: "Bitte eine Datei unter 5 MB wählen.", variant: "destructive" });
      return;
    }
    void uploadFile(file);
  }, [uploadFile, toast]);

  return { handleFile, isUploading, progress };
}

// ─── ImageUploadButton ────────────────────────────────────────────────────────

function ImageUploadButton({ label, onFile, isUploading, progress, className }: {
  label: string; onFile: (f: File) => void; isUploading: boolean; progress: number; className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={inputRef} type="file" accept={ACCEPTED_TYPES.join(",")} className="sr-only"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) { onFile(f); e.target.value = ""; } }} />
      <button type="button" onClick={() => inputRef.current?.click()} disabled={isUploading}
        className={`flex items-center gap-2 rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-600 transition-colors hover:border-gray-500 hover:bg-gray-100 disabled:opacity-50 ${className ?? ""}`}>
        {isUploading ? (
          <><span className="h-3.5 w-3.5 rounded-full border-2 border-gray-400 border-t-black animate-spin shrink-0" />{progress > 0 ? `${progress} %` : "Wird hochgeladen …"}</>
        ) : (
          <><Upload className="h-3.5 w-3.5 shrink-0" />{label}</>
        )}
      </button>
    </>
  );
}

// ─── Live Preview ─────────────────────────────────────────────────────────────

function LivePreview({
  profile,
  logoUrl,
  photoUrls,
  publicBio,
  services,
  availability,
}: {
  profile: ProfileWithCompleteness;
  logoUrl: string;
  photoUrls: string[];
  publicBio: string;
  services: PartnerService[];
  availability: PartnerAvailabilityWindow[];
}) {
  const todayIso = (new Date().getDay() + 6) % 7;
  const todayWindow = availability.find((w) => w.dayOfWeek === todayIso);
  const namedServices = services.filter((s) => s.name.trim());
  const minPrice = namedServices.reduce<number | null>((min, s) => {
    if (s.priceEur == null) return min;
    return min === null ? s.priceEur : Math.min(min, s.priceEur);
  }, null);

  return (
    <div className="sticky top-20 space-y-3">
      <div className="flex items-center gap-2 text-xs text-gray-400 font-medium uppercase tracking-widest">
        <Eye className="h-3.5 w-3.5" />
        App-Vorschau
      </div>

      {/* Phone frame */}
      <div className="rounded-3xl border-4 border-gray-200 bg-white overflow-hidden shadow-xl max-w-[280px]">
        {/* Hero */}
        <div className="relative h-36 bg-gray-100">
          {photoUrls[0] ? (
            <img src={photoUrls[0]} alt="" className="w-full h-full object-cover"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
          ) : logoUrl ? (
            <img src={logoUrl} alt="" className="w-full h-full object-cover"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <ImageIcon className="h-10 w-10 text-gray-300" />
            </div>
          )}
          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
          {/* Logo badge */}
          {logoUrl && (
            <div className="absolute bottom-3 left-3 w-10 h-10 rounded-xl overflow-hidden border-2 border-white/80 bg-white">
              <img src={logoUrl} alt="" className="w-full h-full object-cover"
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
            </div>
          )}
        </div>

        <div className="p-4 space-y-3">
          {/* Name + type */}
          <div>
            <div className="font-bold text-sm truncate">{profile.companyName}</div>
            <div className="text-xs text-gray-500 mt-0.5 flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {profile.city ?? "—"}
            </div>
          </div>

          {/* Stars + price */}
          <div className="flex items-center justify-between">
            <div className="flex gap-0.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="h-3 w-3 fill-black text-black" />
              ))}
              <span className="text-xs text-gray-400 ml-1">Neu</span>
            </div>
            {minPrice != null && (
              <span className="text-xs font-medium text-gray-700">Ab {minPrice} €</span>
            )}
          </div>

          {/* Bio */}
          {publicBio && (
            <p className="text-xs text-gray-600 line-clamp-3 leading-relaxed">{publicBio}</p>
          )}

          {/* Today hours */}
          {todayWindow && (
            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <div className="w-1.5 h-1.5 rounded-full bg-black shrink-0" />
              Heute {todayWindow.openTime}–{todayWindow.closeTime} Uhr
            </div>
          )}

          {/* Services */}
          {namedServices.length > 0 && (
            <div className="space-y-1.5">
              {namedServices.slice(0, 2).map((s) => (
                <div key={s.id} className="flex items-center justify-between text-xs py-1.5 border-b border-gray-100 last:border-0">
                  <span className="font-medium truncate flex-1">{s.name}</span>
                  <span className="text-gray-400 shrink-0 ml-2">
                    {s.priceEur != null ? `${s.priceEur} €` : "Auf Anfrage"}
                  </span>
                </div>
              ))}
              {namedServices.length > 2 && (
                <div className="text-xs text-gray-400">+{namedServices.length - 2} weitere …</div>
              )}
            </div>
          )}

          {/* Photo grid */}
          {photoUrls.length > 1 && (
            <div className="grid grid-cols-3 gap-1 pt-1">
              {photoUrls.slice(1, 4).map((url, i) => (
                <img key={i} src={url} alt="" className="w-full h-14 rounded-lg object-cover"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
              ))}
            </div>
          )}

          {/* CTA */}
          <div className="bg-black text-white text-center text-xs font-semibold rounded-xl py-2.5 mt-1">
            Termin anfragen
          </div>
        </div>
      </div>

      <p className="text-xs text-gray-400 text-center">Aktualisiert sich live mit deinen Änderungen</p>
    </div>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function CompletenessBar({ score, total, items }: { score: number; total: number; items: CompletenessItem[] }) {
  const pct = Math.round((score / total) * 100);
  const isComplete = score === total;
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-700">Profil-Vollständigkeit</h3>
        <span className={`text-sm font-bold ${isComplete ? "text-black" : "text-gray-500"}`}>{score} / {total}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden mb-4">
        <div className="h-2 rounded-full bg-black transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-2">
        {items.map((item) => (
          <div key={item.key} className={`flex items-center gap-2 text-sm ${item.ok ? "text-black font-medium" : "text-gray-400"}`}>
            {item.ok ? <CheckCircle className="h-4 w-4 shrink-0" /> : <Circle className="h-4 w-4 shrink-0" />}
            {item.label}
          </div>
        ))}
      </div>
      {isComplete && (
        <div className="mt-3 pt-3 border-t border-gray-100 flex items-center gap-2 text-xs text-black font-medium">
          <CheckCircle className="h-3.5 w-3.5 shrink-0" />
          Profil vollständig — sichtbar im FoodLoop Connect
        </div>
      )}
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
      <h3 className="text-sm font-semibold text-gray-700">{title}</h3>
      {children}
    </div>
  );
}

function ServiceRow({ service, onChange, onRemove }: {
  service: PartnerService; onChange: (s: PartnerService) => void; onRemove: () => void;
}) {
  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 space-y-2">
      <div className="flex items-start gap-2">
        <Input placeholder="Name des Angebots" value={service.name} onChange={(e) => onChange({ ...service, name: e.target.value })} className="flex-1 h-8 text-sm" />
        <button type="button" onClick={onRemove} className="text-gray-400 hover:text-gray-700 mt-1 shrink-0"><Trash2 className="h-4 w-4" /></button>
      </div>
      <Input placeholder="Kurze Beschreibung (optional)" value={service.description ?? ""}
        onChange={(e) => onChange({ ...service, description: e.target.value || null })} className="h-8 text-sm" />
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Clock className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
          <Input type="number" placeholder="Dauer (Min.)" value={service.durationMin ?? ""}
            onChange={(e) => onChange({ ...service, durationMin: e.target.value ? parseInt(e.target.value, 10) : null })}
            className="h-8 text-sm pl-7" min={0} />
        </div>
        <div className="relative flex-1">
          <Euro className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
          <Input type="number" placeholder="Preis (€, leer = auf Anfrage)" value={service.priceEur ?? ""}
            onChange={(e) => onChange({ ...service, priceEur: e.target.value ? parseFloat(e.target.value) : null })}
            className="h-8 text-sm pl-7" min={0} />
        </div>
      </div>
    </div>
  );
}

function AvailabilityEditor({ value, onChange }: {
  value: PartnerAvailabilityWindow[]; onChange: (v: PartnerAvailabilityWindow[]) => void;
}) {
  const toggleDay = (day: number) => {
    const exists = value.find((w) => w.dayOfWeek === day);
    if (exists) {
      onChange(value.filter((w) => w.dayOfWeek !== day));
    } else {
      onChange([...value, { dayOfWeek: day, openTime: "08:00", closeTime: "18:00" }].sort((a, b) => a.dayOfWeek - b.dayOfWeek));
    }
  };
  const updateWindow = (day: number, field: "openTime" | "closeTime", val: string) => {
    onChange(value.map((w) => w.dayOfWeek === day ? { ...w, [field]: val } : w));
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        {DAY_LABELS.map((label, idx) => {
          const active = value.some((w) => w.dayOfWeek === idx);
          return (
            <button key={idx} type="button" onClick={() => toggleDay(idx)}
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
              <Input type="time" value={w.openTime} onChange={(e) => updateWindow(w.dayOfWeek, "openTime", e.target.value)} className="h-7 w-28 text-xs" />
              <span className="text-gray-400">–</span>
              <Input type="time" value={w.closeTime} onChange={(e) => updateWindow(w.dayOfWeek, "closeTime", e.target.value)} className="h-7 w-28 text-xs" />
            </div>
          ))}
        </div>
      )}
      {value.length === 0 && <p className="text-xs text-gray-400">Wähle die Wochentage aus, an denen du verfügbar bist.</p>}
    </div>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function PartnerProfilePage() {
  const { isSignedIn, isLoaded } = useUser();
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const { data: profile, isLoading, error, refetch } = useGetPartnerProfile({
    query: {
      queryKey: getGetPartnerProfileQueryKey(),
      enabled: isLoaded && isSignedIn === true,
      retry: false,
    },
  }) as { data: ProfileWithCompleteness | undefined; isLoading: boolean; error: { status?: number } | null; refetch: () => void };

  const { mutate: saveProfile, isPending: isSaving } = useUpdatePartnerProfile();

  const [logoUrl,      setLogoUrl]      = useState<string>("");
  const [photoUrls,    setPhotoUrls]    = useState<string[]>([]);
  const [publicBio,    setPublicBio]    = useState("");
  const [services,     setServices]     = useState<PartnerService[]>([]);
  const [availability, setAvailability] = useState<PartnerAvailabilityWindow[]>([]);
  const [isPublished,  setIsPublished]  = useState(false);
  const [initialized,  setInitialized]  = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (profile && !initialized) {
    setLogoUrl(profile.logoUrl ?? "");
    setPhotoUrls(profile.photoUrls ?? []);
    setPublicBio(profile.publicBio ?? "");
    setServices(profile.services ?? []);
    setAvailability(profile.availability ?? []);
    setIsPublished((profile as typeof profile & { published?: boolean }).published ?? false);
    setInitialized(true);
  }

  // Debounced autosave — fires 1.5 s after the last change
  useEffect(() => {
    if (!initialized) return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    setAutosaveStatus("idle");
    autosaveTimer.current = setTimeout(() => {
      const validServices = services.filter((s) => s.name.trim());
      setAutosaveStatus("saving");
      saveProfile(
        { data: { logoUrl: logoUrl.trim() || null, photoUrls, publicBio: publicBio.trim() || null, services: validServices, availability, published: isPublished } },
        {
          onSuccess: () => { setAutosaveStatus("saved"); void refetch(); },
          onError:   () => { setAutosaveStatus("idle"); },
        },
      );
    }, 1500);
    return () => { if (autosaveTimer.current) clearTimeout(autosaveTimer.current); };
  }, [logoUrl, photoUrls, publicBio, services, availability, isPublished]); // eslint-disable-line react-hooks/exhaustive-deps

  const { handleFile: handleLogoFile,  isUploading: isLogoUploading,  progress: logoProgress  } = useImageUpload((url) => setLogoUrl(url));
  const { handleFile: handlePhotoFile, isUploading: isPhotoUploading, progress: photoProgress } = useImageUpload((url) => setPhotoUrls((prev) => [...prev.slice(0, 7), url]));

  const removePhoto    = (idx: number) => setPhotoUrls((prev) => prev.filter((_, i) => i !== idx));
  const addService     = useCallback(() => setServices((prev) => [...prev, { id: crypto.randomUUID(), name: "", description: null, durationMin: null, priceEur: null }]), []);
  const updateService  = useCallback((idx: number, s: PartnerService) => setServices((prev) => prev.map((item, i) => i === idx ? s : item)), []);
  const removeService  = useCallback((idx: number) => setServices((prev) => prev.filter((_, i) => i !== idx)), []);

  const handleSave = () => {
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    const validServices = services.filter((s) => s.name.trim());
    saveProfile(
      { data: { logoUrl: logoUrl.trim() || null, photoUrls, publicBio: publicBio.trim() || null, services: validServices, availability, published: isPublished } },
      {
        onSuccess: () => { void refetch(); setAutosaveStatus("saved"); toast({ title: "Profil gespeichert", description: "Deine Änderungen wurden übernommen." }); },
        onError:   () => { toast({ title: "Fehler beim Speichern", description: "Bitte versuche es erneut.", variant: "destructive" }); },
      },
    );
  };

  // ── Guards ────────────────────────────────────────────────────────────────

  if (!isLoaded) return <div className="flex min-h-[50vh] items-center justify-center"><div className="h-6 w-6 rounded-full border-2 border-black border-t-transparent animate-spin" /></div>;

  if (!isSignedIn) return (
    <div className="max-w-lg mx-auto py-20 text-center">
      <p className="text-gray-500 mb-4">Bitte melde dich an, um dein Profil zu bearbeiten.</p>
      <Button onClick={() => navigate("/sign-in")} className="bg-black text-white hover:bg-gray-800">Anmelden</Button>
    </div>
  );

  if (isLoading) return <div className="flex min-h-[50vh] items-center justify-center"><div className="h-6 w-6 rounded-full border-2 border-black border-t-transparent animate-spin" /></div>;

  if (error) {
    const status = (error as { status?: number }).status;
    if (status === 403) return (
      <div className="max-w-lg mx-auto py-20 text-center">
        <div className="w-14 h-14 rounded-full border-2 border-gray-200 flex items-center justify-center text-2xl mx-auto mb-5">⏳</div>
        <h1 className="text-xl font-bold mb-2">Profil noch nicht freigeschaltet</h1>
        <p className="text-gray-500 text-sm mb-6">Das Profil-Dashboard ist erst nach Genehmigung deiner Bewerbung zugänglich.</p>
        <Button variant="outline" className="border-black" onClick={() => navigate("/")}>Zur Startseite</Button>
      </div>
    );
    if (status === 404) return (
      <div className="max-w-lg mx-auto py-20 text-center">
        <h1 className="text-xl font-bold mb-2">Keine Bewerbung gefunden</h1>
        <p className="text-gray-500 text-sm mb-6">Du hast noch keine Partner-Bewerbung eingereicht.</p>
        <Button onClick={() => navigate("/partner/apply")} className="bg-black text-white hover:bg-gray-800">Jetzt bewerben</Button>
      </div>
    );
    return <div className="max-w-lg mx-auto py-20 text-center"><p className="text-gray-500">Fehler beim Laden. Bitte neu laden.</p></div>;
  }

  if (!profile) return null;

  const completeness = profile.completeness ?? {
    score: 0, total: 4,
    items: [
      { label: "Logo", key: "logo", ok: false },
      { label: "Beschreibung", key: "bio", ok: false },
      { label: "Angebote", key: "services", ok: false },
      { label: "Verfügbarkeit", key: "availability", ok: false },
    ],
  };

  return (
    <div className="max-w-5xl mx-auto py-8">
      {/* Two-column layout: editor | live preview */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-8 items-start">

        {/* ── Editor column ─────────────────────────────────────────────── */}
        <div className="space-y-6">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <button type="button" onClick={() => navigate("/")}
                className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-700 mb-3 transition-colors">
                <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
              </button>
              <h1 className="text-2xl font-bold tracking-tight">Profil einrichten</h1>
              <p className="text-sm text-gray-500 mt-1">{profile.companyName} · {profile.city}</p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <Badge className="bg-black text-white border-0 text-xs">Genehmigt</Badge>
              {profile.approvedAt && (
                <span className="text-xs text-gray-400">
                  seit {new Date(profile.approvedAt).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}
                </span>
              )}
              {/* Publish toggle */}
              <button
                type="button"
                onClick={() => setIsPublished((v) => !v)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${
                  isPublished
                    ? "bg-black text-white border-black"
                    : "bg-white text-gray-500 border-gray-300 hover:border-gray-500"
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${isPublished ? "bg-white" : "bg-gray-300"}`} />
                {isPublished ? "Profil sichtbar" : "Profil versteckt"}
              </button>
            </div>
          </div>

          {/* Completeness */}
          <CompletenessBar score={completeness.score} total={completeness.total} items={completeness.items} />

          {/* Logo */}
          <SectionCard title="Logo / Avatar">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                {logoUrl ? (
                  <div className="relative shrink-0 group">
                    <img src={logoUrl} alt="Logo-Vorschau" className="h-16 w-16 rounded-xl object-cover border border-gray-100"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                    <button type="button" onClick={() => setLogoUrl("")}
                      className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-black text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity" title="Logo entfernen">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <div className="h-16 w-16 rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-center shrink-0">
                    <ImageIcon className="h-6 w-6 text-gray-300" />
                  </div>
                )}
                <div className="flex-1 space-y-2">
                  <ImageUploadButton label="Logo hochladen" onFile={handleLogoFile} isUploading={isLogoUploading} progress={logoProgress} className="w-full justify-center" />
                  <p className="text-xs text-gray-400">JPEG, PNG oder WebP · max. 5 MB</p>
                </div>
              </div>
              <div>
                <Label className="text-xs text-gray-400 mb-1 block">Oder URL direkt einfügen</Label>
                <Input placeholder="https://example.com/logo.png" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} className="text-sm" />
              </div>
            </div>
          </SectionCard>

          {/* Photos */}
          <SectionCard title="Fotos (max. 8)">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <ImageUploadButton label={`Foto hochladen (${photoUrls.length}/8)`} onFile={handlePhotoFile} isUploading={isPhotoUploading} progress={photoProgress}
                  className={photoUrls.length >= 8 ? "pointer-events-none opacity-40" : ""} />
                <p className="text-xs text-gray-400">JPEG, PNG oder WebP · max. 5 MB</p>
              </div>
              {photoUrls.length > 0 ? (
                <div className="grid grid-cols-4 gap-2">
                  {photoUrls.map((url, idx) => (
                    <div key={idx} className="relative group">
                      <img src={url} alt={`Foto ${idx + 1}`} className="h-20 w-full rounded-xl object-cover border border-gray-100"
                        onError={(e) => { (e.target as HTMLImageElement).parentElement!.style.display = "none"; }} />
                      <button type="button" onClick={() => removePhoto(idx)}
                        className="absolute top-1 right-1 h-5 w-5 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-20 rounded-xl border border-dashed border-gray-200 text-gray-400">
                  <ImageIcon className="h-5 w-5 mb-1" /><span className="text-xs">Noch keine Fotos</span>
                </div>
              )}
            </div>
          </SectionCard>

          {/* Public bio */}
          <SectionCard title="Öffentliche Beschreibung">
            <div>
              <Label className="text-xs text-gray-500 mb-1.5 block">Diese Beschreibung erscheint auf deiner Partner-Karte in der FoodLoop App.</Label>
              <Textarea placeholder="Beschreibe dein Angebot und was FoodLoop-Nutzer bei dir erwartet …"
                value={publicBio} onChange={(e) => setPublicBio(e.target.value)} rows={4} maxLength={600} className="resize-none" />
              <div className="text-right text-xs text-gray-400 mt-1">{publicBio.length} / 600</div>
            </div>
          </SectionCard>

          {/* Services */}
          <SectionCard title="Angebote & Leistungen">
            <div className="space-y-2">
              {services.map((s, idx) => (
                <ServiceRow key={s.id} service={s} onChange={(updated) => updateService(idx, updated)} onRemove={() => removeService(idx)} />
              ))}
            </div>
            <Button type="button" variant="outline" size="sm" onClick={addService} className="mt-1 border-gray-300">
              <Plus className="h-4 w-4 mr-1.5" /> Angebot hinzufügen
            </Button>
          </SectionCard>

          {/* Availability */}
          <SectionCard title="Öffnungszeiten / Verfügbarkeit">
            <AvailabilityEditor value={availability} onChange={setAvailability} />
          </SectionCard>

          {/* Pillar badges (read-only) */}
          <SectionCard title="Gesundheitssäulen">
            <div className="flex flex-wrap gap-2">
              {profile.supportedPillars.map((p: string) => (
                <Badge key={p} variant="outline" className="text-xs border-gray-300 text-gray-700 capitalize">{p}</Badge>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-1">Diese Zuordnung wurde bei deiner Bewerbung festgelegt und kann nur durch das FoodLoop-Team geändert werden.</p>
          </SectionCard>

          {/* Save CTA */}
          <div className="flex items-center justify-between pt-2 pb-8">
            <p className="text-xs text-gray-400">
              {autosaveStatus === "saving" && (
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full border-2 border-gray-400 border-t-transparent animate-spin inline-block" />
                  Wird automatisch gespeichert …
                </span>
              )}
              {autosaveStatus === "saved" && "Automatisch gespeichert"}
              {autosaveStatus === "idle" && "Änderungen werden automatisch gespeichert"}
            </p>
            <Button onClick={handleSave} disabled={isSaving || isLogoUploading || isPhotoUploading} className="bg-black text-white hover:bg-gray-800 min-w-28">
              {isSaving ? (
                <span className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />Speichern …
                </span>
              ) : (
                <span className="flex items-center gap-1.5">Speichern<ChevronRight className="h-4 w-4" /></span>
              )}
            </Button>
          </div>
        </div>

        {/* ── Live preview column ────────────────────────────────────────── */}
        <div className="hidden lg:block">
          <LivePreview
            profile={profile}
            logoUrl={logoUrl}
            photoUrls={photoUrls}
            publicBio={publicBio}
            services={services}
            availability={availability}
          />
        </div>
      </div>
    </div>
  );
}
