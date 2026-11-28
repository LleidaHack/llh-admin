"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  Ticket,
  Building2,
  Users,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { catalanValidation, clearValidation } from "@/lib/locale";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loading, ErrorBox } from "@/components/shared";
import {
  ApiError,
  errorMessage,
  canEnterPanel,
  clearSession,
  hasSession,
  request,
  type Profile,
} from "@/lib/api";
import { ViewerContext } from "@/lib/viewer";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/raffles", label: "Sortejos", icon: Ticket },
  { href: "/events", label: "Esdeveniments", icon: CalendarDays },
  { href: "/companies", label: "Empreses", icon: Building2 },
  { href: "/users", label: "Usuaris", icon: Users },
];

export default function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [checking, setChecking] = useState(true);
  const [connectionError, setConnectionError] = useState("");
  const [retry, setRetry] = useState(0);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("sidebar-collapsed") === "1");
    } catch {}
  }, []);
  const toggleSidebar = () =>
    setCollapsed((current) => {
      try {
        localStorage.setItem("sidebar-collapsed", current ? "0" : "1");
      } catch {}
      return !current;
    });

  useEffect(() => {
    let active = true;
    if (!hasSession()) {
      router.replace("/login");
      return;
    }
    setChecking(true);
    setConnectionError("");
    request<Profile>("/v1/auth/me")
      .then((p) => {
        if (!active) return;
        if (!canEnterPanel(p))
          throw new ApiError(403, "Cal un compte d'organitzador.");
        setProfile(p);
        setChecking(false);
      })
      .catch((error) => {
        if (!active) return;
        if (
          !(error instanceof ApiError) ||
          ![401, 403].includes(error.status)
        ) {
          setConnectionError(errorMessage(error));
          setChecking(false);
          return;
        }
        clearSession();
        router.replace("/login?reason=expired");
      });
    const expire = () => {
      clearSession();
      router.replace("/login?reason=expired");
    };
    window.addEventListener("session-expired", expire);
    return () => {
      active = false;
      window.removeEventListener("session-expired", expire);
    };
  }, [router, retry]);

  if (connectionError)
    return (
      <div className="mx-auto max-w-lg space-y-4 p-12">
        <ErrorBox error={connectionError} />
        <p>
          No s’ha pogut comprovar la sessió. Pots tornar-ho a provar sense
          introduir les credencials de nou.
        </p>
        <Button onClick={() => setRetry((value) => value + 1)}>
          Tornar-ho a provar
        </Button>
      </div>
    );

  if (checking || !profile)
    return (
      <div className="p-12">
        <Loading />
      </div>
    );

  const envLabel = process.env.NEXT_PUBLIC_ENVIRONMENT_LABEL || "Local";

  return (
    <div
      className="app-shell"
      data-sidebar={collapsed ? "collapsed" : "open"}
      onInvalidCapture={catalanValidation}
      onInputCapture={clearValidation}
    >
      <aside className="sidebar" id="panel-sidebar">
        <div className="brand">
          <span className="brand-wordmark" role="img" aria-label="LleidaHack" />
        </div>
        <p className="nav-caption">ESPAI D&apos;ORGANITZACIÓ</p>
        <nav aria-label="Navegació principal">
          {nav.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Button
                key={item.href}
                asChild
                variant={active ? "secondary" : "ghost"}
                className={cn("nav-button", active && "nav-active")}
              >
                <Link href={item.href}>
                  <item.icon data-icon="inline-start" />
                  {item.label}
                </Link>
              </Button>
            );
          })}
        </nav>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="sidebar-toggle"
              aria-label={collapsed ? "Mostrar el menú" : "Amagar el menú"}
              aria-controls="panel-sidebar"
              aria-expanded={!collapsed}
              onClick={toggleSidebar}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <span className="text-sm text-muted-foreground">
              Panell de gestió
            </span>
            <span
              id="topbar-slot"
              className="min-w-0 truncate text-sm font-semibold"
            />
            <Badge variant="outline">{envLabel}</Badge>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm sm:block">{profile.name}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Tancar la sessió"
              onClick={() => {
                clearSession();
                router.replace("/login");
              }}
            >
              <LogOut />
            </Button>
          </div>
        </header>
        <main className="main-content">
          <ViewerContext.Provider value={profile}>
            {children}
          </ViewerContext.Provider>
        </main>
      </div>
    </div>
  );
}
