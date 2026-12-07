import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

// Carries the HTTP status alongside the message, so a thrown error says both
// what went wrong and how the route should answer.
export class AdminError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Prefer the newer publishable key; the legacy anon key still works as a fallback.
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // null (rather than a throw) lets callers show a "setup" state when Supabase isn't configured.
  return url && key ? { url, key } : null;
}
export function publicClient() {
  const config = supabaseConfig();
  if (!config)
    throw new AdminError("Connect Supabase using docs/admin-setup.md.", 503);
  // Cookie-less, anonymous client: there is no user session to store or refresh.
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export async function serverClient() {
  const config = supabaseConfig();
  if (!config)
    throw new AdminError("Connect Supabase using docs/admin-setup.md.", 503);
  const jar = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        try {
          values.forEach(({ name, value, options }) =>
            jar.set(name, value, options),
          );
        } catch {
          /* Server render cannot write; handlers refresh sessions. */
        }
      },
    },
  });
}
export async function requireOwner() {
  const client = await serverClient();
  // getUser asks the Auth server to verify the token instead of trusting the cookie as-is.
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) throw new AdminError("Sign in to continue.", 401);
  // Being signed in is not enough: the account must also be on the admin_users allowlist.
  const { data, error: lookupError } = await client
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (lookupError)
    throw new AdminError("Database setup is incomplete or unavailable.", 503);
  if (!data)
    throw new AdminError("This account is not the portfolio owner.", 403);
  return client;
}
export async function getAdminStatus(): Promise<{
  status: "setup" | "signed-out" | "forbidden" | "ready" | "error";
  message?: string;
}> {
  if (!supabaseConfig()) return { status: "setup" };
  try {
    await requireOwner();
    return { status: "ready" };
  } catch (error) {
    const e = error as AdminError;
    return {
      status:
        e.status === 401
          ? "signed-out"
          : e.status === 403
            ? "forbidden"
            : "error",
      message: e.message,
    };
  }
}
