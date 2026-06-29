import { Link } from "wouter";
import { partnerRoles } from "@/lib/data";
import { Building2, Dumbbell, Footprints, HeartPulse, ShieldCheck, ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const ICONS: Record<string, React.ElementType> = {
  Dumbbell,
  Footprints,
  Building2,
  ShieldCheck,
  HeartPulse,
};

export default function Landing() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      <div className="max-w-3xl w-full space-y-8">
        <div className="text-center space-y-4">
          <h1 className="text-4xl font-semibold tracking-tight text-foreground">FoodLoop Partner</h1>
          <p className="text-lg text-muted-foreground max-w-xl mx-auto">
            Wählen Sie ein Demo-Dashboard aus, um die B2B-Ansicht der FoodLoop Super App zu erleben. Alle Daten sind anonymisiert und aggregiert.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {partnerRoles.map((role) => {
            const Icon = ICONS[role.icon] || Building2;
            return (
              <Link key={role.id} href={`/${role.id}`}>
                <Card className="hover:border-foreground/50 transition-colors cursor-pointer group h-full">
                  <CardHeader className="pb-4">
                    <div className="flex justify-between items-start">
                      <div className="p-2.5 bg-muted rounded-md group-hover:bg-foreground group-hover:text-background transition-colors">
                        <Icon className="w-5 h-5" />
                      </div>
                      <ArrowRight className="w-5 h-5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all transform -translate-x-2 group-hover:translate-x-0" />
                    </div>
                    <CardTitle className="text-xl mt-4">{role.label}</CardTitle>
                    <CardDescription className="text-sm font-medium text-foreground">{role.orgName}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">{role.tagline}</p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>

        <div className="mt-10 pt-8 border-t border-border text-center">
          <p className="text-sm text-muted-foreground mb-3">
            Noch kein FoodLoop-Partner? Bewirb dich jetzt.
          </p>
          <Link href="/partner/apply">
            <button className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-foreground text-background text-sm font-semibold hover:opacity-90 transition-opacity">
              Partner werden →
            </button>
          </Link>
        </div>
      </div>
    </div>
  );
}
