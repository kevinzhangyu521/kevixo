// Server decisions. Public flags can hide a feature, but cannot authorize it.
type ServiceEnv = Readonly<Record<string, string | undefined>>;

export function getPaidServicePolicy(env: ServiceEnv = process.env) {
  const aiAvailable = env.AI_COACHING_SERVER_ENABLED === "true" &&
    env.NEXT_PUBLIC_AI_COACHING_ENABLED === "true" && Boolean(env.OPENAI_API_KEY?.trim());
  const coachBenefitsReady = aiAvailable && env.COACH_AI_BENEFITS_READY === "true" &&
    env.ANALYSIS_QUOTA_ENABLED === "true";
  const paddleConfigured = Boolean(
    env.NEXT_PUBLIC_PADDLE_CLIENT_SIDE_TOKEN?.trim().startsWith("live_") &&
    env.NEXT_PUBLIC_PADDLE_COACH_MONTHLY_PRICE_ID?.trim() &&
    env.PADDLE_API_KEY?.trim() && env.PADDLE_WEBHOOK_SECRET?.trim(),
  );
  const newCoachCheckoutOpen = env.VERCEL_ENV === "production" && coachBenefitsReady &&
    env.COACH_CHECKOUT_ENABLED === "true" && env.NEXT_PUBLIC_COACH_CHECKOUT_ENABLED === "true" && paddleConfigured;
  return { aiAvailable, coachBenefitsReady, newCoachCheckoutOpen };
}
