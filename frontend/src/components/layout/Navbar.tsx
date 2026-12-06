import { Link, NavLink, useLocation } from "react-router-dom";
import { Award, Compass, Trophy, UserRound, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { homeFor, useAuth } from "@/lib/auth";
import Logo from "./Logo";
import NotificationBell from "@/components/community/NotificationBell";
import BuddyAvatar from "@/components/community/BuddyAvatar";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { MySettings } from "@/lib/community";

export default function Navbar() {
  const { user, profile } = useAuth();
  const location = useLocation();
  const settings = useQuery({ queryKey: ["community", "me"], queryFn: () => apiGet<MySettings>("/community/me"), enabled: !!profile, staleTime: 60_000 });
  const testActive = /^\/student\/topics\/[^/]+\/test\/?$/.test(location.pathname);
  const initials = (profile?.name ?? user?.email ?? "U").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-amber-900/10 bg-white/80 backdrop-blur-xl" data-testid="app-navbar">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-2 px-3 sm:gap-6 sm:px-6 lg:px-8">
        <Link to={profile ? homeFor(profile.role) : "/"} data-testid="nav-logo-link" className="flex shrink-0 items-center transition-transform duration-200 hover:-translate-y-0.5">
          <Logo className="h-6 min-[360px]:h-7 sm:h-10" />
        </Link>
        <div className="flex items-center gap-1 sm:gap-3">
          {profile && !testActive && (
            <nav className="flex items-center gap-0.5 sm:gap-1" data-testid="community-nav">
              {[
                ...(profile.role === "student" ? [{ to: "/explore", label: "Explore", Icon: Compass }, { to: "/badges", label: "Badges", Icon: Award }] : []),
                { to: "/people", label: "People", Icon: Users },
                { to: "/hall-of-fame", label: "Hall of Fame", Icon: Trophy },
              ].map(({ to, label, Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  title={label}
                  data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}-link`}
                  className={({ isActive }) => cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2 py-2 text-sm font-semibold transition-[color,background-color] duration-200 sm:px-3.5",
                    isActive ? "bg-orange-100 text-orange-800" : "text-slate-600 hover:bg-amber-50 hover:text-ink",
                  )}
                >
                  <Icon className="size-4" /><span className="hidden md:inline">{label}</span>
                </NavLink>
              ))}
            </nav>
          )}
          {profile && !testActive && <NotificationBell />}
          {user ? (
            testActive ? (
              <button
                type="button"
                disabled
                title="Finish or submit the test first"
                className="flex cursor-not-allowed items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-2 py-1.5 opacity-60"
                data-testid="header-profile-button"
                aria-label="Profile unavailable. Finish or submit the test first"
              >
                <Avatar photo={profile?.photoURL ?? user.photoURL} initials={initials} />
                <span className="hidden pr-2 text-sm font-semibold text-slate-700 sm:inline">{profile?.name ?? user.displayName ?? "Profile"}</span>
                <span className="sr-only" data-testid="header-profile-disabled-tooltip">Finish or submit the test first</span>
              </button>
            ) : (
              <Link
                to="/profile"
                className="flex shrink-0 items-center gap-2 rounded-full border border-amber-900/10 bg-white p-1 shadow-sm transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md sm:px-2 sm:py-1.5"
                data-testid="header-profile-button"
              >
                {settings.data && !(profile?.photoURL ?? user.photoURL) ? <BuddyAvatar equipped={settings.data.equipped} size={34} /> : <Avatar photo={profile?.photoURL ?? user.photoURL} initials={initials} />}
                <span className="hidden pr-2 text-sm font-semibold text-slate-800 sm:inline">{profile?.name ?? user.displayName ?? "Profile"}</span>
              </Link>
            )
          ) : (
            <div className="flex gap-2">
              <Link to="/sign-in" className={buttonVariants({ variant: "ghost", size: "sm" })} data-testid="nav-login-link">Log in</Link>
              <Link to="/sign-up" className={buttonVariants({ size: "sm" })} data-testid="nav-signup-link">Get started</Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function Avatar({ photo, initials }: { photo: string | null | undefined; initials: string }) {
  return photo ? (
    <img src={photo} alt="" className="size-9 rounded-full object-cover" referrerPolicy="no-referrer" data-testid="header-profile-avatar" />
  ) : (
    <span className="grid size-9 place-items-center rounded-full bg-amber-100 font-heading text-xs font-bold text-amber-900" data-testid="header-profile-avatar">
      {initials || <UserRound className="size-4" />}
    </span>
  );
}