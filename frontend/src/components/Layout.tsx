import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CalendarDays, ChevronDown, LayoutDashboard, LogOut, Menu, Sparkles, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { cn, getInitials } from "../lib/utils";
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
      "rounded-full px-3.5 py-1.5 text-sm font-medium transition-smooth",
      active
        ? "bg-sage-100 text-sage-800"
        : "text-stone-600 hover:bg-sand-100 hover:text-charcoal"
    );

  return (
    <div className="flex min-h-screen flex-col bg-ivory text-charcoal">
      <header className="sticky top-0 z-40 border-b border-sand-200/80 bg-ivory/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-sage-800">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sage-600 text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="leading-none">
              <div className="font-serif text-lg tracking-tight text-charcoal">Ahoum</div>
              <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-stone-500">
                Sessions
              </div>
            </div>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden items-center gap-1.5 md:flex">
            <Link to="/" className={navLinkCls(location.pathname === "/")}>
              Explore
            </Link>
            {user && (
              <Link to="/dashboard" className={navLinkCls(location.pathname === "/dashboard")}>
                My Bookings
              </Link>
            )}
            {user?.role === "creator" && (
              <Link to="/creator" className={navLinkCls(location.pathname === "/creator")}>
                Creator Studio
              </Link>
            )}

            <div className="ml-2 flex items-center gap-2">
              {user ? (
                <>
                  <NotificationBell />
                  <div className="relative" ref={menuRef}>
                  <button
                    onClick={() => setMenuOpen((o) => !o)}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    className="flex items-center gap-2 rounded-full border border-sand-200 bg-white py-1 pl-1.5 pr-3 text-sm shadow-sm transition-smooth hover:border-sage-400"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sage-600 text-xs font-semibold text-white">
                      {getInitials(user.name || user.email)}
                    </span>
                    <span className="max-w-[120px] truncate text-xs font-medium text-charcoal">
                      {user.name || user.email}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-stone-400" />
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-52 overflow-hidden rounded-2xl border border-sand-200 bg-white p-1.5 shadow-lift"
                    >
                      <div className="border-b border-sand-100 px-3 py-2">
                        <div className="truncate text-xs font-semibold text-charcoal">
                          {user.name || "Member"}
                        </div>
                        <div className="truncate text-[11px] text-stone-500">{user.email}</div>
                        <span className="mt-1 inline-block rounded-full bg-sage-50 px-2 py-0.5 text-[10px] font-medium capitalize text-sage-700">
                          {user.role}
                        </span>
                      </div>
                      <Link
                        to="/dashboard"
                        onClick={() => setMenuOpen(false)}
                        className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-stone-700 hover:bg-sand-50"
                      >
                        <CalendarDays className="h-3.5 w-3.5" />
                        My Bookings & Profile
                      </Link>
                      {user.role === "creator" && (
                        <Link
                          to="/creator"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-stone-700 hover:bg-sand-50"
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
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign out
                      </button>
                    </div>
                  )}
                  </div>
                </>
              ) : (
                <Link
                  to="/auth/done"
                  className="inline-flex h-9 items-center rounded-full bg-sage-600 px-5 text-xs font-semibold text-white shadow-sm transition-smooth hover:bg-sage-700"
                >
                  Sign in
                </Link>
              )}
            </div>
          </nav>

          {/* Mobile toggle */}
          <button
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            className="rounded-full p-2 text-stone-600 hover:bg-sand-100 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="border-t border-sand-200 bg-white px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1.5">
              <Link to="/" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-sand-50">
                Explore
              </Link>
              {user ? (
                <>
                  <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-sand-50">
                    My Bookings & Profile
                  </Link>
                  {user.role === "creator" && (
                    <Link to="/creator" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-sand-50">
                      Creator Studio
                    </Link>
                  )}
                  <button
                    onClick={() => {
                      setMobileOpen(false);
                      logout();
                    }}
                    className="rounded-xl px-3 py-2 text-left text-sm font-medium text-rose-700 hover:bg-rose-50"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <Link
                  to="/auth/done"
                  onClick={() => setMobileOpen(false)}
                  className="mt-1 rounded-full bg-sage-600 px-4 py-2 text-center text-sm font-semibold text-white"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>

      <footer className="border-t border-sand-200 bg-sand-100/60 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-stone-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2 font-serif text-sm text-charcoal">
            <Sparkles className="h-3.5 w-3.5 text-sage-600" />
            Ahoum Sessions
          </div>
          <div>Thoughtfully held spiritual-wellness sessions · Privacy-first bookings</div>
        </div>
      </footer>
    </div>
  );
}
