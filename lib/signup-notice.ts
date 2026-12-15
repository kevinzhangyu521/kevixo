import { createHash, timingSafeEqual } from "node:crypto";

export type SignupJob = {
  user_id: string;
  lease_token: string;
  email: string;
  registered_at: string;
  confirmed_at: string;
};
type MailConfig = { from: string; to: string; key: string };
type MailOutcome = "sent" | "invalid_record" | "provider_rejected" | "provider_throttled" | "provider_unavailable";
type Dependencies = {
  claim(scope: string): Promise<SignupJob[]>;
  finish(job: SignupJob, state: MailOutcome): Promise<void>;
  send(job: SignupJob, config: MailConfig): Promise<MailOutcome>;
};

const mailbox = /^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/;
const digest = (s: string) => createHash("sha256").update(s).digest();
const response = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function sendSignupNotice(job: SignupJob, config: MailConfig, call: typeof fetch = fetch): Promise<MailOutcome> {
  if (!mailbox.test(job.email ?? "") || !Number.isFinite(Date.parse(job.registered_at))
      || !Number.isFinite(Date.parse(job.confirmed_at))) return "invalid_record";
  try {
    const result = await call("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `kevixo-signup-v1/${job.user_id}`,
      },
      body: JSON.stringify({
        from: config.from,
        to: [config.to],
        subject: "Kevixo | 新用户注册成功",
        text: [
          "Kevixo 有一名新用户注册成功。",
          `注册时间（ISO 8601）：${job.registered_at}`,
          `用户邮箱：${job.email}`,
          "邮箱状态：Supabase Auth 已确认（可能为免验证注册的自动确认）。",
        ].join("\n"),
      }),
    });
    if (result.ok) return "sent"; // Accepted by provider, not proof of inbox delivery.
    if (result.status === 429) return "provider_throttled";
    if (result.status === 409 || result.status >= 500) return "provider_unavailable";
    return "provider_rejected";
  } catch {
    return "provider_unavailable";
  }
}

export async function handleSignupNotices(req: Request, env: Record<string, string | undefined>, deps: Dependencies) {
  const from = env.SIGNUP_NOTICE_FROM_EMAIL?.trim() ?? "";
  const to = env.SIGNUP_NOTICE_ADMIN_EMAIL?.trim() ?? "";
  const key = env.SIGNUP_NOTICE_RESEND_API_KEY?.trim() ?? "";
  const secret = env.SIGNUP_NOTICE_CRON_SECRET ?? "";
  if (env.SIGNUP_NOTICE_ENABLED !== "true" || !mailbox.test(from) || !mailbox.test(to) || !key || secret.length < 32) {
    return response(404, { error: "Not found" });
  }
  const header = req.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(header), digest(`Bearer ${secret}`))) {
    return response(401, { error: "Unauthorized" });
  }

  try {
    // A changed sender, recipient, provider key or payload version must not replay an uncertain send.
    const scope = digest(JSON.stringify(["resend:v1", from, to, key])).toString("hex");
    const jobs = await deps.claim(scope);
    const done = await Promise.allSettled(jobs.map(async (job) => {
      const outcome = await deps.send(job, { from, to, key });
      await deps.finish(job, outcome);
      return outcome;
    }));
    const accepted = done.filter((r) => r.status === "fulfilled" && r.value === "sent").length;
    const unresolved = done.filter((r) => r.status === "rejected").length;
    return response(unresolved ? 503 : 200, { claimed: jobs.length, accepted, unresolved });
  } catch {
    return response(503, { error: "Notification queue unavailable" });
  }
}
