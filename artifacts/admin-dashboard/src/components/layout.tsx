import { useClerk, useUser } from "@clerk/react";
import { Link, useLocation } from "wouter";
import {
  LayoutDashboard,
  Users,
  FileText,
  Flag,
  Shield,
  Gift,
  LogOut,
  AlertTriangle,
  Bot,
  ShoppingBag,
  ClipboardList,
  DollarSign,
  BookOpen,
  Activity,
  Database,
  Link2,
  Gauge,
  BadgeCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

const NAV_ITEMS = [
  { href: "/", label: "Übersicht", icon: LayoutDashboard },
  { href: "/users", label: "Nutzer", icon: Users },
  { href: "/applications", label: "Bewerbungen", icon: FileText },
  { href: "/moderation", label: "Moderation", icon: Shield },
  { href: "/connect", label: "Connect", icon: BadgeCheck },
  { href: "/privacy", label: "Datenschutz", icon: AlertTriangle },
  { href: "/flags", label: "Feature-Flags", icon: Flag },
  { href: "/rewards", label: "Rewards", icon: Gift },
  { href: "/coach", label: "Coach", icon: Bot },
  { href: "/shop", label: "Shop", icon: ShoppingBag },
  { href: "/orders", label: "Bestellungen", icon: ClipboardList },
  { href: "/costs", label: "Betriebskosten", icon: DollarSign },
  { href: "/articles", label: "Artikel", icon: BookOpen },
  { href: "/running", label: "Lauf-Analytics", icon: Activity },
  { href: "/kpis", label: "Core-Engine KPIs", icon: Gauge },
  { href: "/database", label: "Datenbank", icon: Database },
  { href: "/content-links", label: "Content-Links", icon: Link2 },
];

export function AdminLayout({
  children,
  pendingApplications = 0,
  openReports = 0,
  openPrivacy = 0,
}: {
  children: React.ReactNode;
  pendingApplications?: number;
  openReports?: number;
  openPrivacy?: number;
}) {
  const { signOut } = useClerk();
  const { user } = useUser();
  const [location] = useLocation();

  const badges: Record<string, number> = {
    "/applications": pendingApplications,
    "/moderation": openReports,
    "/privacy": openPrivacy,
  };

  return (
    <div className="min-h-[100dvh] flex bg-background">
      {/* Sidebar */}
      <aside className="hidden md:flex flex-col w-56 border-r border-border bg-background shrink-0">
        <div className="h-14 flex items-center gap-2.5 px-4 border-b border-border">
          <img
            src={`${basePath}/logo.svg`}
            alt="FoodLoop"
            className="h-7 w-7"
          />
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight">FoodLoop</div>
            <div className="text-xs text-muted-foreground">Admin</div>
          </div>
        </div>

        <nav className="flex-1 py-4 px-2 space-y-0.5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const isActive = href === "/" ? location === "/" : location.startsWith(href);
            const badge = badges[href] ?? 0;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent"
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </span>
                {badge > 0 && (
                  <Badge
                    variant="outline"
                    className={`text-xs px-1.5 py-0 h-4 ${
                      isActive ? "border-background/30 text-background" : ""
                    }`}
                  >
                    {badge}
                  </Badge>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-3 space-y-1">
          <div className="px-3 py-1">
            <p className="text-xs font-medium truncate">
              {user?.primaryEmailAddress?.emailAddress ?? "Admin"}
            </p>
            <p className="text-xs text-muted-foreground">Administrator</p>
          </div>
          <button
            type="button"
            onClick={() => signOut({ redirectUrl: `${basePath}/sign-in` })}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Abmelden
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile top bar */}
        <header className="md:hidden sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-border bg-background px-4">
          <img src={`${basePath}/logo.svg`} alt="FoodLoop" className="h-7 w-7" />
          <span className="font-semibold text-sm">FoodLoop Admin</span>
          <div className="ml-auto">
            <button
              type="button"
              onClick={() => signOut({ redirectUrl: `${basePath}/sign-in` })}
              className="flex items-center gap-1 text-xs text-muted-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
              Abmelden
            </button>
          </div>
        </header>

        {/* Mobile nav */}
        <nav className="md:hidden flex overflow-x-auto border-b border-border bg-background px-2 py-1.5 gap-1 shrink-0">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const isActive = href === "/" ? location === "/" : location.startsWith(href);
            const badge = badges[href] ?? 0;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {label}
                {badge > 0 && (
                  <span className="ml-0.5 rounded-full bg-foreground text-background text-[10px] px-1">
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
