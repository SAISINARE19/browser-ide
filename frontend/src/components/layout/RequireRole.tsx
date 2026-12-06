import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { homeFor, useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";
import AppShell from "./AppShell";
import { ErrorPanel, FullPageLoader } from "./States";

export default function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { ready, user, profile, profileStatus, refetchProfile } = useAuth();
  const location = useLocation();

  if (!ready) return <FullPageLoader label="Checking your session…" />;
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  if (profileStatus === "missing") return <Navigate to="/complete-profile" replace />;
  if (profileStatus === "error")
    return (
      <AppShell>
        <ErrorPanel
          title="We couldn't load your profile"
          message="The server didn't respond. It may be waking up — please try again."
          onRetry={refetchProfile}
        />
      </AppShell>
    );
  if (!profile) return <FullPageLoader label="Loading your profile…" />;
  if (profile.role !== role) return <Navigate to={homeFor(profile.role)} replace />;
  return <>{children}</>;
}
