import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AuthProvider } from "./auth/AuthContext";
import { BrandLogo } from "./components/BrandLogo";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Layout } from "./components/Layout";
import { CatalogPage } from "./pages/CatalogPage";
import { ExplorePage } from "./pages/ExplorePage";
import { PractitionersPage } from "./pages/PractitionersPage";
import { PractitionerDetailPage } from "./pages/PractitionerDetailPage";
import { PracticesPage } from "./pages/PracticesPage";
import { PracticeDetailPage } from "./pages/PracticeDetailPage";
import { CompanionPage } from "./pages/CompanionPage";
import { GrowthPage } from "./pages/GrowthPage";
import { SessionDetailPage } from "./pages/SessionDetailPage";
import { AuthDonePage } from "./pages/AuthDonePage";
import { JourneyPage } from "./pages/JourneyPage";
import { UserDashboardPage } from "./pages/UserDashboardPage";
import { CreatorDashboardPage } from "./pages/CreatorDashboardPage";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-ivory text-ink">
      <header className="px-6 py-5">
        <Link to="/" aria-label="Back to Ahoum Sessions">
          <BrandLogo variant="dark" />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-4 pb-10 sm:px-6">
        <div className="w-full">{children}</div>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route
                path="/auth/done"
                element={
                  <AuthLayout>
                    <AuthDonePage />
                  </AuthLayout>
                }
              />
              <Route
                path="*"
                element={
                  <Layout>
                    <Routes>
                      <Route path="/" element={<CatalogPage />} />
                      <Route path="/journey" element={<JourneyPage />} />
                      <Route path="/explore" element={<ExplorePage />} />
                      <Route path="/practitioners" element={<PractitionersPage />} />
                      <Route path="/practitioners/:id" element={<PractitionerDetailPage />} />
                      <Route path="/practices" element={<PracticesPage />} />
                      <Route path="/practices/:slug" element={<PracticeDetailPage />} />
                      <Route path="/companion" element={<CompanionPage />} />
                      <Route path="/growth" element={<GrowthPage />} />
                      <Route path="/sessions/:id" element={<SessionDetailPage />} />
                      <Route path="/dashboard" element={<UserDashboardPage />} />
                      <Route path="/creator" element={<CreatorDashboardPage />} />
                    </Routes>
                  </Layout>
                }
              />
            </Routes>
            <Toaster
              position="bottom-right"
              closeButton
              toastOptions={{
                classNames: {
                  toast:
                    "rounded-[14px] border border-linen bg-white font-sans text-sm text-ink shadow-lift",
                  title: "font-medium text-ink",
                  description: "text-xs text-stone-600",
                  success: "border-forest/30 bg-cream text-forest",
                  error: "border-terracotta-500/40 bg-terracotta-50 text-terracotta-600",
                  warning: "border-amber-200 bg-amber-50 text-amber-800",
                  info: "border-linen bg-ivory text-ink",
                  closeButton: "border-linen bg-white text-stone-600 hover:bg-ivory",
                },
              }}
            />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>
);
