// Session boundary: Clerk owns the sign-in state; the frontend's extra duty is wiping the
// react-query cache so one account's data never renders for the next.
import { queryClient } from "./queryClient";
import { setCachedToken } from "./api";

let signOutFn: (() => Promise<unknown>) | null = null;
export function setSignOut(fn: () => Promise<unknown>) {
  signOutFn = fn;
}

// Call before every login/signup.
export function beginSession(): void {
  queryClient.clear();
}

// Call from every sign-out control; the hard redirect resets all in-memory state.
export async function endSession(redirectTo: string = "/sign-in"): Promise<void> {
  try {
    await signOutFn?.();
  } finally {
    setCachedToken(null);
    queryClient.clear();
    window.location.assign(redirectTo);
  }
}
