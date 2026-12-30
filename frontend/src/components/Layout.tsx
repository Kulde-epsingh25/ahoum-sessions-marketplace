import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CalendarDays, ChevronDown, Compass, Feather, LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { cn, getInitials } from "../lib/utils";
import { BrandLogo } from "./BrandLogo";
import { NotificationBell } from "./NotificationBell";

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const navLinkCls = (active: boolean) =>
    cn(
      "inline-flex min-h-[44px] items-center rounded-full px-3.5 text-sm font-medium transition-smooth",
      active
        ? "bg-linen/80 text-forest"
        : "text-stone-600 hover:bg-ivory hover:text-ink"
    );

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <header className="sticky top-0 z-40 border-b border-linen/70 bg-cream/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="Ahoum Sessions Home" className="shrink-0">
            <BrandLogo variant="dark" />
          </Link>

          {/* Desktop nav — 4 focused primary destinations */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            <Link to="/explore" className={navLinkCls(location.pathname === "/explore")}>
              Explore
            </Link>
            <Link
              to="/practitioners"
              className={navLinkCls(location.pathname.startsWith("/practitioners"))}
            >
              Practitioners
            </Link>
            <Link
              to="/practices"
              className={navLinkCls(location.pathname.startsWith("/practices"))}
            >
              Practices
            </Link>
            <Link
              to="/companion"
              className={navLinkCls(location.pathname === "/companion")}
            >
              AI Companion
            </Link>

            <div className="ml-3 flex items-center gap-2">
              {user ? (
                <>
                  <NotificationBell />
                  <div className="relative" ref={menuRef}>
                    <button
                      onClick={() => setMenuOpen((o) => !o)}
                      aria-expanded={menuOpen}
                      aria-haspopup="menu"
                      className="flex items-center gap-2 rounded-full border border-linen bg-white py-1 pl-1.5 pr-3 text-sm shadow-sm transition-smooth hover:border-sage-400"
                    >
                      {user.avatar_url ? (
                        <img
                          src={user.avatar_url}
                          alt={user.name || user.email}
                          className="h-7 w-7 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-forest text-xs font-semibold text-cream">
                          {getInitials(user.name || user.email)}
                        </span>
                      )}
                      <span className="max-w-[120px] truncate text-xs font-medium text-ink">
                        {user.name || user.email}
                      </span>
                      <ChevronDown className="h-3.5 w-3.5 text-stone-500" />
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-linen bg-white p-1.5 shadow-lift"
                      >
                        <div className="border-b border-ivory px-3 py-2">
                          <div className="truncate text-xs font-semibold text-ink">
                            {user.name || "Member"}
                          </div>
                          <div className="truncate text-[11px] text-stone-500">{user.email}</div>
                          <span className="mt-1 inline-block rounded-full bg-sage-50 px-2 py-0.5 text-[10px] font-medium capitalize text-forest">
                            {user.role}
                          </span>
                        </div>
                        <Link
                          to="/journey"
                          onClick={() => setMenuOpen(false)}
                          className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-stone-700 hover:bg-ivory"
                        >
                          <Feather className="h-3.5 w-3.5" />
                          Your Journey
                        </Link>
                        <Link
                          to="/growth"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-stone-700 hover:bg-ivory"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          My Growth
                        </Link>
                        <Link
                          to="/dashboard"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-stone-700 hover:bg-ivory"
                        >
                          <CalendarDays className="h-3.5 w-3.5" />
                          My Bookings
                        </Link>
                        {user.role === "creator" && (
                          <Link
                            to="/creator"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-stone-700 hover:bg-ivory"
                          >
                            <LayoutDashboard className="h-3.5 w-3.5" />
                            Creator Studio
                          </Link>
                        )}
                        <button
                          onClick={() => {
                            setMenuOpen(false);
                            logout();
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-terracotta-600 hover:bg-terracotta-50"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Sign out
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <Link
                    to="/auth/done"
                    className="inline-flex min-h-[44px] items-center rounded-full border border-stone-300 bg-white px-4 text-sm font-medium text-ink transition-smooth hover:bg-ivory"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/auth/done?mode=signup"
                    className="inline-flex min-h-[44px] items-center rounded-full bg-forest px-5 text-sm font-semibold text-cream shadow-soft transition-smooth hover:bg-sage-700"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </nav>

          {/* Mobile toggle */}
          <button
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            className="flex h-11 w-11 items-center justify-center rounded-full text-stone-600 hover:bg-ivory md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="border-t border-linen bg-white px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1.5">
              {user && (
                <Link to="/journey" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-ivory">
                  Your Journey
                </Link>
              )}
              <Link to="/explore" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-ivory">
                Explore
              </Link>
              <Link to="/practitioners" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-ivory">
                Practitioners
              </Link>
              <Link to="/practices" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-ivory">
                Practices
              </Link>
              <Link to="/companion" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-ivory">
                AI Companion
              </Link>
              {user && (
                <Link to="/growth" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-ivory">
                  My Growth
                </Link>
              )}
              <a href="/#how-it-works" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-ivory">
                How It Works
              </a>
              {user ? (
                <>
                  <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-ivory">
                    My Mindful Space
                  </Link>
                  {user.role === "creator" && (
                    <Link to="/creator" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-ivory">
                      Creator Studio
                    </Link>
                  )}
                  <button
                    onClick={() => {
                      setMobileOpen(false);
                      logout();
                    }}
                    className="rounded-xl px-3 py-2 text-left text-sm font-medium text-terracotta-600 hover:bg-terracotta-50"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Link
                    to="/auth/done"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-full border border-stone-300 px-4 py-2 text-center text-xs font-medium text-ink"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/auth/done?mode=signup"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-full bg-forest px-4 py-2 text-center text-xs font-semibold text-cream"
                  >
                    Get Started
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:py-10">
        <div key={location.pathname} className="animate-page-enter">
          {children}
        </div>
      </main>

      <footer className={cn("border-t border-linen bg-ivory py-10", user ? "pb-24 md:pb-10" : "")}>
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <BrandLogo variant="dark" />
            <p className="mt-2 max-w-xs font-serif text-sm italic text-stone-500">
              “Understand yourself. Find your direction. Grow with intention.”
            </p>
          </div>
          <div className="flex flex-wrap gap-5 text-xs font-medium text-stone-600">
            <Link to="/explore" className="hover:text-forest">Explore</Link>
            <a href="/#pillars" className="hover:text-forest">How Ahoum Works</a>
            <Link to="/journey" className="hover:text-forest">Your Journey</Link>
            <Link to="/auth/done" className="hover:text-forest">Sign In</Link>
            <a href="/api/docs/" className="hover:text-forest">API Docs</a>
          </div>
          <div className="text-xs text-stone-500">
            © {new Date().getFullYear()} Ahoum · Privacy-first bookings
          </div>
        </div>
      </footer>

      {/* Compact mobile bottom navigation for authenticated users */}
      {user && (
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-linen/70 bg-white/85 backdrop-blur-md md:hidden"
        >
          <div
            className={cn(
              "mx-auto grid max-w-md",
              user.role === "creator" ? "grid-cols-4" : "grid-cols-3"
            )}
          >
            <Link
              to="/journey"
              className={cn(
                "flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium",
                location.pathname === "/journey" ? "text-forest" : "text-stone-500"
              )}
            >
              <Feather className="h-4 w-4" aria-hidden="true" />
              <span>Journey</span>
            </Link>
            <Link
              to="/explore"
              className={cn(
                "flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium",
                location.pathname === "/explore" ? "text-forest" : "text-stone-500"
              )}
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Explore</span>
            </Link>
            <Link
              to="/dashboard"
              className={cn(
                "flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium",
                location.pathname === "/dashboard" ? "text-forest" : "text-stone-500"
              )}
            >
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              <span>Bookings</span>
            </Link>
            {user.role === "creator" && (
              <Link
                to="/creator"
                className={cn(
                  "flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-medium",
                  location.pathname === "/creator" ? "text-forest" : "text-stone-500"
                )}
              >
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                <span>Studio</span>
              </Link>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
