import React from "react";

import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import {
  QueryClient,
  QueryClientProvider
} from "@tanstack/react-query";

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate
} from "react-router-dom";

import {
  AuthProvider,
  useAuth
} from "@/contexts/AuthContext";

import { AppProvider } from "@/contexts/AppContext";
import { AppLayout } from "@/components/AppLayout";

// Common pages
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import VenuesPage from "./pages/VenuesPage";
import NotificationsPage from "./pages/NotificationsPage";
import SettingsPage from "./pages/SettingsPage";

// Faculty pages
import BookVenuePage from "./pages/BookVenuePage";
import MyBookingsPage from "./pages/MyBookingsPage";
import RequestsPage from "./pages/RequestsPage";

// Staff pages
import EquipmentRequestsPage from "./pages/EquipmentRequestsPage";

// Admin pages
import AllBookingsPage from "./pages/AllBookingsPage";
import ManageUsersPage from "./pages/ManageUsersPage";
import ManageVenuesPage from "./pages/ManageVenuesPage";
import ReportsPage from "./pages/ReportsPage";
import AdminTransferRequestsPage from "./pages/AdminTransferRequestsPage";

// Error page
import NotFound from "./pages/NotFound";



const ROLES = {
  ADMIN: "admin",
  FACULTY: "faculty",
  STAFF: "staff"
};

// Protected route with role-based access control.

function ProtectedRoute({
  children,
  allowedRoles
}) {

  const {
    isAuthenticated,
    user
  } = useAuth();

  // User must be authenticated.

  if (!isAuthenticated) {

    return (
      <Navigate
        to="/"
        replace
      />
    );
  }

  // Wait until authenticated user data exists.

  if (!user) {

    return (

      <div className="min-h-screen flex items-center justify-center">

        <p className="text-muted-foreground">

          Loading user information...

        </p>

      </div>

    );
  }

  // Restrict access to permitted roles.

  if (
    allowedRoles &&
    !allowedRoles.includes(user.role)
  ) {

    return (
      <Navigate
        to="/dashboard"
        replace
      />
    );
  }

  return (

    <AppLayout>

      {children}

    </AppLayout>

  );
}

// Application routes.

function AppRoutes() {

  const {
    isAuthenticated,
    loading
  } = useAuth();

  // Wait for authentication initialization.

  if (loading) {

    return (

      <div className="min-h-screen flex items-center justify-center bg-background">

        <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />

      </div>

    );
  }

  return (

    <Routes>

      {/* LOGIN ROUTE */}

      <Route

        path="/"

        element={
          isAuthenticated
            ? <Navigate to="/dashboard" replace />
            : <LoginPage />
        }
      />

      {/* COMMON ROUTES */}

      <Route

        path="/dashboard"

        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />

      <Route

        path="/venues"

        element={
          <ProtectedRoute>
            <VenuesPage />
          </ProtectedRoute>
        }
      />

      <Route

        path="/notifications"

        element={
          <ProtectedRoute>
            <NotificationsPage />
          </ProtectedRoute>
        }
      />

      {/* FACULTY AND ADMIN BOOKING ROUTES */}

      <Route

        path="/book"

        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.FACULTY,
              ROLES.ADMIN
            ]}
          >
            <BookVenuePage />
          </ProtectedRoute>
        }
      />

      <Route

        path="/my-bookings"

        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.FACULTY,
              ROLES.ADMIN
            ]}
          >
            <MyBookingsPage />
          </ProtectedRoute>
        }
      />

      {/* FACULTY-ONLY REQUESTS */}

      <Route

        path="/requests"

        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.FACULTY
            ]}
          >
            <RequestsPage />
          </ProtectedRoute>
        }
      />

      {/* STAFF AND ADMIN EQUIPMENT ROUTES */}

      <Route

        path="/equipment-requests"

        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.STAFF,
              ROLES.ADMIN
            ]}
          >
            <EquipmentRequestsPage />
          </ProtectedRoute>
        }
      />

      {/* ADMIN-ONLY ROUTES */}

      <Route

        path="/all-bookings"

        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.ADMIN
            ]}
          >
            <AllBookingsPage />
          </ProtectedRoute>
        }
      />

      {/* ADMIN TRANSFER REQUEST MANAGEMENT */}

      <Route

        path="/transfer-requests"

        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.ADMIN
            ]}
          >
            <AdminTransferRequestsPage />
          </ProtectedRoute>
        }
      />

      {/* ADMIN USER MANAGEMENT */}

      <Route

        path="/manage-users"

        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.ADMIN
            ]}
          >
            <ManageUsersPage />
          </ProtectedRoute>
        }
      />

      {/* ADMIN VENUE MANAGEMENT */}

      <Route

        path="/manage-venues"

        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.ADMIN
            ]}
          >
            <ManageVenuesPage />
          </ProtectedRoute>
        }
      />

      {/* ADMIN REPORTS */}

      <Route

        path="/reports"

        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.ADMIN
            ]}
          >
            <ReportsPage />
          </ProtectedRoute>
        }
      />

      {/* SETTINGS */}

      <Route

        path="/settings"

        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />

      {/* UNKNOWN ROUTES */}

      <Route

        path="*"

        element={<NotFound />}
      />

    </Routes>

  );
}

// Root application component.

function SessionProviders() {

  const [queryClient] = React.useState(
    () => new QueryClient()
  );

  React.useEffect(() => {

    return () => {
      queryClient.clear();
    };

  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>

      <AppProvider>

        <AppRoutes />

      </AppProvider>

    </QueryClientProvider>
  );
}

function SessionBoundary() {

  const { sessionId } = useAuth();

  return (
    <SessionProviders key={sessionId} />
  );
}

const App = () => {

  return (

    <TooltipProvider>

      <Toaster />

      <Sonner />

      <BrowserRouter>

        <AuthProvider>

          <SessionBoundary />

        </AuthProvider>

      </BrowserRouter>

    </TooltipProvider>

  );
};

export default App;
