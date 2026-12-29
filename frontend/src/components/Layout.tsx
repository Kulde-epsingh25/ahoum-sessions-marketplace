import React from "react";
import { Link, useLocation } from "react-router-dom";
import { LogOut, Sparkles } from "lucide-react";
import { useAuth } from "../auth/AuthContext";

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();

  return (
    <div className="min-h-screen flex flex-col bg-sand-50 text-stone-900">
      <header className="sticky top-0 z-30 border-b border-sand-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2 text-sage-800">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sage-700 text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-base font-semibold tracking-tight">Ahoum Sessions</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-4 text-sm">
            <Link
              to="/"
              className={`rounded-md px-2.5 py-1.5 font-medium transition ${
                location.pathname === "/" ? "text-sage-800 bg-sage-50" : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Explore
            </Link>

            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className={`rounded-md px-2.5 py-1.5 font-medium transition ${
                    location.pathname === "/dashboard"
                      ? "text-sage-800 bg-sage-50"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Bookings
                </Link>
                {user.role === "creator" && (
                  <Link
                    to="/creator"
                    className={`rounded-md px-2.5 py-1.5 font-medium transition ${
                      location.pathname === "/creator"
                        ? "text-sage-800 bg-sage-50"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    Creator Studio
                  </Link>
                )}
                <button
                  onClick={logout}
                  title="Sign out"
                  className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </>
            ) : (
              <Link
                to="/auth/done"
                className="rounded-lg bg-sage-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sage-800 transition"
              >
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>

      <footer className="border-t border-sand-200 bg-white/60 py-6 text-center text-xs text-stone-500">
        Ahoum SpiritualTech · Sessions Marketplace
      </footer>
    </div>
  );
}
