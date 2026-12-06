import { SignIn } from "@clerk/react";
import AuthLayout from "@/components/layout/AuthLayout";

export default function Login() {
  return (
    <AuthLayout bare title="Log in" subtitle="Welcome back. Pick up exactly where your understanding left off.">
      <div data-testid="clerk-sign-in">
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp />
      </div>
    </AuthLayout>
  );
}
