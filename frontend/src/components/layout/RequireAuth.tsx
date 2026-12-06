import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { FullPageLoader } from "./States";

export default function RequireAuth({ children }: { children: ReactNode }) {
  const { ready, user, profileStatus } = useAuth();
  const location = useLocation();
  if (!ready || (user && profileStatus === "loading")) return <FullPageLoader label="Loading your profile…" />;
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  if (profileStatus === "missing") return <Navigate to="/complete-profile" replace />;
  return <>{children}</>;
}