import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Titlebar } from './components/Titlebar';
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { AppLayout } from '@/components/layout/AppLayout';
import { useEffect, lazy, Suspense } from "react";
import { trackEvent } from "@/lib/aptabase";
import { getVersion } from "@tauri-apps/api/app";
// Pages (keep Auth & OverlayWindow eager for instant startup/overlay)
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import NotFound from "./pages/NotFound";
import { OverlayWindow } from "./pages/OverlayWindow";

const FleetOverview = lazy(() => import("./pages/FleetOverview"));
const MyStats = lazy(() => import("./pages/MyStats"));
const Settings = lazy(() => import("./pages/Settings"));
const UserManagement = lazy(() => import("./pages/UserManagement"));
const SystemLogs = lazy(() => import("./pages/SystemLogs"));
const DeveloperPanel = lazy(() => import("./pages/DeveloperPanel"));
const Announcements = lazy(() => import("./pages/Announcements"));
const Events = lazy(() => import("./pages/Events"));
const CalendarPage = lazy(() => import("./pages/Calendar"));
const Telemetry = lazy(() => import("./pages/Telemetry"));
const Overlay = lazy(() => import("./pages/Overlay").then(m => ({ default: m.Overlay })));

import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { TelemetryProvider } from "@/contexts/TelemetryContext";
import { useDiscordRpc } from '@/hooks/useDiscordRpc';

const queryClient = new QueryClient();

// Protected route wrapper
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  return <>{children}</>;
}

function ProtectedLayout() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <Outlet />
      </AppLayout>
    </ProtectedRoute>
  );
}

// Auth route - redirect if already logged in
function AuthRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

import { useBrightness } from "@/hooks/useBrightness";
import { usePresence } from "@/hooks/usePresence";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { supabase } from "@/integrations/supabase/client";
import { isOverlayActive, setOverlayActive, syncOverlayToggleHotkey } from "@/lib/overlayManager";

function GlobalHooks() {
  useDiscordRpc();
  useBrightness(); 
  
  const { user } = useAuth();
  usePresence(user?.id);

  // Initialize overlay window and global hotkey on startup
  useEffect(() => {
    syncOverlayToggleHotkey();
    if (isOverlayActive()) {
      setOverlayActive(true);
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;

    // Run only in Tauri environment
    if ((window as any).__TAURI_INTERNALS__) {
      const unlisten = getCurrentWindow().onCloseRequested(async () => {
        await supabase
          .from("profiles")
          .update({
            last_seen: new Date().toISOString(),
            is_online: false,
          })
          .eq("user_id", user.id);
      });

      return () => {
        unlisten.then((fn) => fn());
      };
    }
  }, [user?.id]);

  return null;
}

function AppTelemetryTracker() {
  const location = useLocation();

  useEffect(() => {
    trackEvent("page_viewed", { page: location.pathname });
  }, [location]);

  useEffect(() => {
    const checkVersion = async () => {
      try {
        const currentVersion = await getVersion();
        const storedVersion = localStorage.getItem("app_version");
        if (storedVersion && storedVersion !== currentVersion) {
          trackEvent("app_updated", { from: storedVersion, to: currentVersion });
        }
        localStorage.setItem("app_version", currentVersion);
      } catch (e) {
        // Ignored in non-Tauri env
      }
    };
    checkVersion();
  }, []);

  return null;
}

function AppRoutes() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <Routes>
      {/* Auth */}
      <Route path="/auth" element={<AuthRoute><Auth /></AuthRoute>} />
      
      {/* Protected Routes */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route element={<ProtectedLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/fleet" element={<FleetOverview />} />
        <Route path="/my-stats" element={<MyStats />} />
        <Route path="/users" element={<UserManagement />} />
        <Route path="/logs" element={<SystemLogs />} />
        <Route path="/announcements" element={<Announcements />} />
        <Route path="/events" element={<Events />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/telemetry" element={<Telemetry />} />
        <Route path="/overlay" element={<Overlay />} />
        <Route path="/developer" element={<DeveloperPanel />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      
      {/* Standalone Transparent Overlay Window */}
      <Route path="/overlay-window" element={<OverlayWindow />} />
      
      {/* 404 */}
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}

function MainShell() {
  const location = useLocation();
  const isOverlayWindow = location.pathname === '/overlay-window';

  if (isOverlayWindow) {
    return (
      <div className="w-screen h-screen overflow-hidden bg-transparent">
        <AppRoutes />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-aura-dark text-white flex flex-col">
      <Titlebar />
      <main className="flex-1 pt-10">
        <AppRoutes />
      </main>
    </div>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <TelemetryProvider>
            <GlobalHooks />
            <AppTelemetryTracker />
            <MainShell />
          </TelemetryProvider>
        </AuthProvider>
      </HashRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;