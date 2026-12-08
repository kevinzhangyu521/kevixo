export function isAiCoachingAvailable(value = process.env.NEXT_PUBLIC_AI_COACHING_ENABLED) {
  return value?.trim().toLowerCase() === "true";
}
