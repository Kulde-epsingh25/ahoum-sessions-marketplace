import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./auth/AuthContext";
import { Layout } from "./components/Layout";
import { CatalogPage } from "./pages/CatalogPage";
import { SessionDetailPage } from "./pages/SessionDetailPage";
import { AuthDonePage } from "./pages/AuthDonePage";
import { UserDashboardPage } from "./pages/UserDashboardPage";
import { CreatorDashboardPage } from "./pages/CreatorDashboardPage";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<CatalogPage />} />
              <Route path="/sessions/:id" element={<SessionDetailPage />} />
              <Route path="/auth/done" element={<AuthDonePage />} />
              <Route path="/dashboard" element={<UserDashboardPage />} />
              <Route path="/creator" element={<CreatorDashboardPage />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>
);
