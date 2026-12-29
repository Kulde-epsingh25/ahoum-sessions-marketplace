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
import { SessionDetailPage } from "./pages/SessionDetailPage";
import { AuthDonePage } from "./pages/AuthDonePage";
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
                      <Route path="/explore" element={<ExplorePage />} />
                      <Route path="/sessions/:id" element={<SessionDetailPage />} />
                      <Route path="/dashboard" element={<UserDashboardPage />} />
                      <Route path="/creator" element={<CreatorDashboardPage />} />
                    </Routes>
                  </Layout>
                }
              />
            </Routes>
            <Toaster position="bottom-right" richColors closeButton />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>
);
