import { SignUp } from "@clerk/react";
import { GraduationCap, Presentation } from "lucide-react";
import AuthLayout from "@/components/layout/AuthLayout";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

export function RolePicker({ role, onChange }: { role: Role | null; onChange: (r: Role) => void }) {
  const options: { value: Role; title: string; text: string; Icon: typeof GraduationCap }[] = [
    { value: "student", title: "Student", text: "Watch, test and track what I understand", Icon: GraduationCap },
    { value: "teacher", title: "Teacher", text: "See class understanding and review flags", Icon: Presentation },
  ];
  return (
    <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Role">
      {options.map(({ value, title, text, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={role === value}
          onClick={() => onChange(value)}
          data-testid={`role-option-${value}`}
          className={cn(
            "rounded-xl border p-4 text-left transition-[border-color,background-color] duration-150",
            role === value ? "border-brand bg-amber-100" : "border-slate-200 bg-panel hover:border-slate-400",
          )}
        >
          <Icon className={cn("size-5", role === value ? "text-brand-deep" : "text-slate-600")} />
          <p className="mt-2 font-heading text-sm font-semibold text-ink">{title}</p>
          <p className="mt-0.5 text-xs text-slate-600">{text}</p>
        </button>
      ))}
    </div>
  );
}

// Role (student/teacher) is picked right after sign-up on /complete-profile.
export default function Signup() {
  return (
    <AuthLayout bare title="Create your account" subtitle="One account, one role.">
      <div data-testid="clerk-sign-up">
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
      </div>
    </AuthLayout>
  );
}
