import React from "react";
import { Link, useLocation } from "wouter";
import { partnerRoles } from "@/lib/data";
import { ArrowLeft, Building2, Dumbbell, Footprints, HeartPulse, ShieldCheck, Menu } from "lucide-react";

const ICONS: Record<string, React.ElementType> = {
  Dumbbell,
  Footprints,
  Building2,
  ShieldCheck,
  HeartPulse,
};

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground font-sans">
      <header className="sticky top-0 z-40 w-full border-b border-border bg-background/80 backdrop-blur-md">
        <div className="container mx-auto flex h-14 items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" className="font-semibold text-lg tracking-tight hover:opacity-70 transition-opacity">
              FoodLoop <span className="font-normal text-muted-foreground">Partner</span>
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
                  className={`flex items-center gap-2 text-sm font-medium transition-colors ${
                    isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {role.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="flex-1 container mx-auto px-4 sm:px-8 py-8">
        {children}
      </main>
    </div>
  );
}
