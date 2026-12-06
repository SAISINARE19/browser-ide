import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthLayout, { FormError } from "@/components/layout/AuthLayout";
import { FullPageLoader } from "@/components/layout/States";
import { apiPost, errorMessage } from "@/lib/api";
import { homeFor, meKey, useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { endSession } from "@/lib/session";
import type { Profile, ProfileCreate, Role } from "@/lib/types";
import { RolePicker } from "./Signup";

export default function CompleteProfile() {
  const navigate = useNavigate();
  const { ready, user, profile } = useAuth();
  const [name, setName] = useState(user?.displayName ?? "");
  const [role, setRole] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!ready) return <FullPageLoader />;
  if (!user) return <Navigate to="/sign-in" replace />;
  if (profile) return <Navigate to={homeFor(profile.role)} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Please enter your name.");
    if (!role) return setError("Choose whether you are a student or a teacher.");
    setBusy(true);
    try {
      const body: ProfileCreate = { name: name.trim(), role };
      const created = await apiPost<Profile>("/me/profile", body);
      queryClient.setQueryData(meKey(user?.uid), created);
      navigate(homeFor(created.role), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Finish setting up" subtitle={`Signed in as ${user.email}. Tell us who you are to continue.`}>
      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate data-testid="complete-profile-form">
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Full name</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} className="h-11" data-testid="complete-name-input" />
        </div>
        <div className="flex flex-col gap-2">
          <Label>I am a…</Label>
          <RolePicker role={role} onChange={setRole} />
        </div>
        <FormError message={error} testId="complete-profile-error" />
        <Button type="submit" size="lg" className="h-11" disabled={busy} data-testid="complete-profile-submit">
          {busy && <Loader2 className="size-4 animate-spin" />} Continue
        </Button>
        <Button type="button" variant="ghost" onClick={() => void endSession()} data-testid="logout-button">
          Log out
        </Button>
      </form>
    </AuthLayout>
  );
}
