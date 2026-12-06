import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useAuth as useClerkAuth, useClerk, useUser } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { ApiError, apiGet, setCachedToken, setTokenGetter } from "./api";
import { setSignOut } from "./session";
import type { Profile, Role } from "./types";

export type ProfileStatus = "signed-out" | "loading" | "ready" | "missing" | "error";

export interface AppUser {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
}

interface AuthState {
  user: AppUser | null;
  ready: boolean;
  profile: Profile | null;
  profileStatus: ProfileStatus;
  refetchProfile: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export const meKey = (uid?: string) => ["me", uid ?? "anon"] as const;
export const fetchMe = () => apiGet<Profile>("/me");
export const homeFor = (role: Role) => (role === "teacher" ? "/teacher" : "/student");

export function AuthProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const { user: clerkUser } = useUser();
  const clerk = useClerk();

  useEffect(() => {
    setSignOut(() => clerk.signOut());
  }, [clerk]);

  useEffect(() => {
    setTokenGetter(isSignedIn ? () => getToken() : null);
    if (!isSignedIn) {
      setCachedToken(null);
      return;
    }
    const refresh = () => void getToken().then(setCachedToken).catch(() => setCachedToken(null));
    refresh();
    const id = window.setInterval(refresh, 45_000);
    return () => window.clearInterval(id);
  }, [isSignedIn, getToken]);

  const user = useMemo<AppUser | null>(
    () =>
      isSignedIn && clerkUser
        ? {
            uid: clerkUser.id,
            email: clerkUser.primaryEmailAddress?.emailAddress ?? "",
            displayName: clerkUser.fullName,
            photoURL: clerkUser.hasImage ? clerkUser.imageUrl : null,
          }
        : null,
    [isSignedIn, clerkUser],
  );

  const query = useQuery({
    queryKey: meKey(user?.uid),
    queryFn: fetchMe,
    enabled: !!user,
    staleTime: 5 * 60_000,
    retry: (count, err) => !(err instanceof ApiError && [401, 403, 404].includes(err.status)) && count < 2,
  });

  let profileStatus: ProfileStatus = "signed-out";
  if (user) {
    if (query.data) profileStatus = "ready";
    else if (query.isError)
      profileStatus = query.error instanceof ApiError && query.error.status === 404 ? "missing" : "error";
    else profileStatus = "loading";
  }

  const value: AuthState = {
    user,
    ready: isLoaded && (!isSignedIn || !!clerkUser),
    profile: query.data ?? null,
    profileStatus,
    refetchProfile: () => void query.refetch(),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
