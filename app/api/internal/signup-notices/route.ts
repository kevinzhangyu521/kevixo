import { createClient } from "@supabase/supabase-js";
import { handleSignupNotices, sendSignupNotice, type SignupJob } from "@/lib/signup-notice";

export const runtime = "nodejs";
export const maxDuration = 30;

export function POST(request: Request) {
  function db() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Notification queue is not configured");
    return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  }
  return handleSignupNotices(request, process.env, {
    async claim(scope) {
      const { data, error } = await db().rpc("claim_kevixo_signup_notices", { p_scope: scope }).abortSignal(AbortSignal.timeout(6000));
      if (error || !Array.isArray(data) || data.length > 5) throw new Error("Notification queue claim failed");
      return data as SignupJob[];
    },
    async finish(job, state) {
      const { data, error } = await db().rpc("finish_kevixo_signup_notice", {
        p_user: job.user_id, p_lease: job.lease_token, p_outcome: state,
      }).abortSignal(AbortSignal.timeout(6000));
      if (error || data !== true) throw new Error("Notification queue receipt not saved");
    },
    send: sendSignupNotice,
  });
}
