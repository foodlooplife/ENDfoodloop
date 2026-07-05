import React from "react";
import { Link, useLocation } from "wouter";
import { partnerRoles } from "@/lib/data";
import { Show, useUser, useClerk } from "@clerk/react";
import { LogoMark } from "@/components/brand";
import {
  Building2,
  Dumbbell,
  Footprints,
  HeartPulse,
  ShieldCheck,
  Lock,
  LogOut,
  UserCircle,
  CalendarCheck,
} from "lucide-react";

const ICONS: Record<string, React.ElementType> = {
  Dumbbell,
  Footprints,
  Building2,
  ShieldCheck,
  HeartPulse,
};

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function AuthControls() {
  const { user } = useUser();
  const { signOut } = useClerk();

  return (
    <>
      <Show when="signed-out">
        <Link
          href="/sign-in"
          className="flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <Lock className="h-4 w-4" />
          Anmelden
        </Link>
      </Show>
      <Show when="signed-in">
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-muted-foreground lg:inline">
            {user?.primaryEmailAddress?.emailAddress ?? "Angemeldet"}
          </span>
          <button
            type="button"
            onClick={() => signOut({ redirectUrl: basePath || "/" })}
            className="flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
            Abmelden
          </button>
        </div>
      </Show>
    </>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground font-sans">
      <header className="sticky top-0 z-40 w-full border-b border-border glass">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="flex items-center gap-2.5 hover:opacity-70 transition-opacity"
              aria-label="FoodLoop Partner – Startseite"
            >
              <LogoMark className="h-7 w-7 text-foreground" />
              <span className="font-semibold text-lg tracking-tight">
                FoodLoop <span className="font-normal text-muted-foreground">Partner</span>
              </span>
            </Link>
          </div>
          <nav className="hidden md:flex items-center gap-6">
            {partnerRoles.map((role) => {
              const Icon = ICONS[role.icon] || Building2;
              const isActive = location === `/${role.id}`;
              return (
                <Link
                  key={role.id}
                  href={`/${role.id}`}
                  className={`relative flex items-center gap-2 py-1 text-sm font-medium transition-colors ${
                    isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {role.label}
                  {isActive && (
                    <span className="absolute -bottom-[19px] left-0 right-0 h-[2px] rounded-full bg-foreground" />
                  )}
                </Link>
              );
            })}
            <Show when="signed-in">
              <Link
                href="/partner/bookings"
                className={`relative flex items-center gap-2 py-1 text-sm font-medium transition-colors ${
                  location === "/partner/bookings"
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <CalendarCheck className="w-4 h-4" />
                Buchungen
                {location === "/partner/bookings" && (
                  <span className="absolute -bottom-[19px] left-0 right-0 h-[2px] rounded-full bg-foreground" />
                )}
              </Link>
            </Show>
            <Show when="signed-in">
              <Link
                href="/partner/profile"
                className={`relative flex items-center gap-2 py-1 text-sm font-medium transition-colors ${
                  location === "/partner/profile"
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <UserCircle className="w-4 h-4" />
                Mein Profil
                {location === "/partner/profile" && (
                  <span className="absolute -bottom-[19px] left-0 right-0 h-[2px] rounded-full bg-foreground" />
                )}
              </Link>
            </Show>
            <Show when="signed-in">
              <Link
                href="/admin"
                className={`relative flex items-center gap-2 py-1 text-sm font-medium transition-colors ${
                  location === "/admin"
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Lock className="w-4 h-4" />
                Admin
                {location === "/admin" && (
                  <span className="absolute -bottom-[19px] left-0 right-0 h-[2px] rounded-full bg-foreground" />
                )}
              </Link>
            </Show>
            <div className="h-4 w-px bg-border" />
            <AuthControls />
          </nav>
        </div>
      </header>
      <main className="flex-1 container mx-auto px-4 sm:px-8 py-8">{children}</main>
      <footer className="border-t border-border py-6">
        <div className="container mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-8 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <LogoMark className="h-4 w-4" opacity={0.5} />
            <span>© 2026 FoodLoop GmbH</span>
          </div>
          <span>Partner-Dashboard</span>
        </div>
      </footer>
    </div>
  );
}
