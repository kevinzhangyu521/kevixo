import { createClient } from "@supabase/supabase-js";
import { redactSensitiveLogText } from "@/lib/log-privacy";
import type { CoachingReport } from "@/services/ai";
import { detectHandHistoryPlatform } from "@/lib/hand-history/detector";
import { buildLeakTracker, type DecisionTheme, type LeakEvidence } from "@/lib/leak-tracker";
import { createPublicShareSummary, generateReviewShareToken, isValidReviewShareToken, type PublicSharedReview } from "@/lib/review-sharing";
import { createLocalHandRecord, normalizeTitle, type LocalHandPayload } from "@/lib/personal-hand-library";

type HandReviewRow = {
  id: string;
  review_id: string;
  created_at: string;
  hand_history: string;
  review_json: CoachingReport | null;
  grade: string | null;
  confidence: number | null;
  difficulty: string | null;
  source_page: string;
  user_agent: string | null;
  user_id: string | null;
  ai_version: string;
  review_source: "hand_history" | "demo" | null;
  decision_theme: DecisionTheme | null;
  is_internal: boolean;
  analysis_kind: "ai_review" | "local_analysis";
  title: string | null;
  local_analysis_json: LocalHandPayload | null;
  save_request_id: string | null;
  updated_at: string;
};

export type PersistedHandReview = {
  id: string;
  reviewId: string;
  createdAt: string;
  handHistory: string;
  report: CoachingReport | null;
  localAnalysis: LocalHandPayload | null;
  analysisKind: "ai_review" | "local_analysis";
  title?: string;
  sourcePage: string;
  userAgent?: string;
  aiVersion: string;
  reviewSource: "hand_history" | "demo" | null;
  userId?: string;
};

type ReviewShareRow = { review_id: string; owner_id: string; share_token: string; created_at: string; revoked_at: string | null };
export type ReviewShareStatus = { active: boolean; publicUrl?: string; createdAt?: string };

export type UserReviewHistoryItem = {
  id: string;
  reviewId: string;
  createdAt: string;
  created_at: string;
  title: string;
  platform: string;
  grade: string;
  confidence: number;
  leak: string;
  mistake: string;
  summary: string;
  analysisKind: "ai_review" | "local_analysis";
};

const tableName = "hand_reviews";

export async function insertHandReview({
  handHistory,
  report,
  userAgent,
  userId,
  reviewSource,
  decisionTheme,
  isInternal = false,
}: {
  handHistory: string;
  report: CoachingReport;
  userAgent?: string;
  userId?: string;
  reviewSource: "hand_history" | "demo" | null;
  decisionTheme: DecisionTheme | null;
  isInternal?: boolean;
}) {
  const supabase = getHandReviewServerClient();
  const payload = {
    review_id: report.reviewId,
    hand_history: handHistory,
    review_json: report,
    grade: report.grade,
    confidence: Math.round(report.confidence),
    difficulty: String(report.difficulty),
    source_page: "/review",
    user_agent: userAgent ?? null,
    user_id: userId ?? null,
    ai_version: "v1",
    review_source: reviewSource,
    decision_theme: decisionTheme,
    is_internal: isInternal,
  };

  logHandReviewInsertPayload(payload);

  const { data, error } = await supabase
    .from(tableName)
    .insert(payload)
    .select()
    .single<HandReviewRow>();

  if (error) {
    console.error("[Kevixo hand review insert failed]", {
      code: error.code,
      message: redactSensitiveLogText(error.message),
    });
    throw new Error(error.message);
  }

  if (!isStoredAiReviewRow(data)) {
    throw new Error("Saved AI review payload is unavailable.");
  }

  return fromRow(data);
}

export async function insertLocalHandReview({
  userId,
  handHistory,
  saveRequestId,
  title,
  isInternal = false,
}: {
  userId: string;
  handHistory: string;
  saveRequestId: string;
  title?: string;
  isInternal?: boolean;
}) {
  const record = createLocalHandRecord({ handHistory, saveRequestId, title });
  const client = getHandReviewAdminClient();
  const existing = await findLocalHandBySaveRequest(userId, saveRequestId);
  if (existing) return existing;
  const { data, error } = await client.from(tableName).insert({
    review_id: record.reviewId,
    hand_history: record.handHistory,
    review_json: null,
    grade: null,
    confidence: null,
    difficulty: null,
    source_page: "/review",
    user_agent: null,
    user_id: userId,
    ai_version: "local-v1",
    review_source: null,
    decision_theme: null,
    is_internal: isInternal,
    analysis_kind: "local_analysis",
    title: record.title,
    local_analysis_json: record.payload,
    save_request_id: record.saveRequestId,
  }).select().single<HandReviewRow>();
  if (error) {
    if (error.code === "23505") {
      const concurrent = await findLocalHandBySaveRequest(userId, saveRequestId);
      if (concurrent) return concurrent;
    }
    throw new Error("Hand could not be saved.");
  }
  return fromRow(data);
}

export async function renameHandReviewForUser(userId: string, reviewId: string, title: string) {
  const normalized = normalizeTitle(title);
  if (!normalized) throw new Error("Enter a name for this hand.");
  const client = getHandReviewAdminClient();
  const { data, error } = await client.from(tableName).update({ title: normalized, updated_at: new Date().toISOString() })
    .eq("user_id", userId).eq("review_id", reviewId).select().maybeSingle<HandReviewRow>();
  if (error) throw new Error("Hand could not be renamed.");
  return data ? fromRow(data) : null;
}

export async function deleteHandReviewForUser(userId: string, reviewId: string) {
  const client = getHandReviewAdminClient();
  const { data, error } = await client.from(tableName).delete().eq("user_id", userId).eq("review_id", reviewId).select("review_id").maybeSingle<{ review_id: string }>();
  if (error) throw new Error("Hand could not be deleted.");
  return Boolean(data);
}

async function findLocalHandBySaveRequest(userId: string, saveRequestId: string) {
  const client = getHandReviewAdminClient();
  const { data, error } = await client.from(tableName).select("*").eq("user_id", userId).eq("save_request_id", saveRequestId).maybeSingle<HandReviewRow>();
  if (error) throw new Error("Saved hand status could not be checked.");
  return data ? fromRow(data) : null;
}

export async function findHandReviewByReviewId(reviewId: string) {
  const supabase = getHandReviewAdminClient();
  const { data, error } = await supabase
    .from(tableName)
    .select("*")
    .eq("review_id", reviewId)
    .not("review_json", "is", null)
    .maybeSingle<HandReviewRow>();

  if (error) {
    throw new Error(error.message);
  }

  return data && isStoredAiReviewRow(data) ? fromRow(data) : null;
}

export async function getReviewShareStatus(ownerId: string, reviewId: string, origin = "https://www.kevixo.com"): Promise<ReviewShareStatus> {
  const row = await findActiveShare(ownerId, reviewId);
  return row ? { active: true, publicUrl: `${origin}/share/${row.share_token}`, createdAt: row.created_at } : { active: false };
}

export async function createReviewShare(ownerId: string, reviewId: string, origin = "https://www.kevixo.com"): Promise<ReviewShareStatus> {
  const review = await findHandReviewForUserByReviewId(ownerId, reviewId);
  if (!review?.report || review.analysisKind !== "ai_review") {
    throw new Error("Public sharing is not available for this saved hand.");
  }
  const existing = await findActiveShare(ownerId, reviewId);
  if (existing) return { active: true, publicUrl: `${origin}/share/${existing.share_token}`, createdAt: existing.created_at };
  const token = generateReviewShareToken();
  const client = getHandReviewAdminClient();
  const { data, error } = await client.from("review_shares").insert({ review_id: reviewId, owner_id: ownerId, share_token: token }).select("review_id, owner_id, share_token, created_at, revoked_at").single<ReviewShareRow>();
  if (error) {
    if (error.code === "23505") {
      const concurrent = await findActiveShare(ownerId, reviewId);
      if (concurrent) return { active: true, publicUrl: `${origin}/share/${concurrent.share_token}`, createdAt: concurrent.created_at };
    }
    throw new Error("Public link could not be created.");
  }
  return { active: true, publicUrl: `${origin}/share/${data.share_token}`, createdAt: data.created_at };
}

export async function revokeReviewShare(ownerId: string, reviewId: string): Promise<void> {
  const client = getHandReviewAdminClient();
  const { error } = await client.from("review_shares").update({ revoked_at: new Date().toISOString() }).eq("owner_id", ownerId).eq("review_id", reviewId).is("revoked_at", null);
  if (error) throw new Error("Public link could not be disabled.");
}

export async function findPublicReviewByToken(token: string): Promise<PublicSharedReview | null> {
  if (!isValidReviewShareToken(token)) return null;
  const client = getHandReviewAdminClient();
  const { data: share, error } = await client.from("review_shares").select("review_id").eq("share_token", token).is("revoked_at", null).maybeSingle<{ review_id: string }>();
  if (error || !share) return null;
  const review = await findHandReviewByReviewId(share.review_id);
  return review?.report ? { summary: createPublicShareSummary({ ...review, report: review.report }), isSample: false } : null;
}

async function findActiveShare(ownerId: string, reviewId: string) {
  const client = getHandReviewAdminClient();
  const { data, error } = await client.from("review_shares").select("review_id, owner_id, share_token, created_at, revoked_at").eq("owner_id", ownerId).eq("review_id", reviewId).is("revoked_at", null).maybeSingle<ReviewShareRow>();
  if (error) throw new Error("Public link status could not be loaded.");
  return data;
}

export async function findHandReviewForUserByReviewId(userId: string, reviewId: string) {
  const supabase = getHandReviewAdminClient();
  const { data, error } = await supabase
    .from(tableName)
    .select("*")
    .eq("user_id", userId)
    .eq("review_id", reviewId)
    .not("review_json", "is", null)
    .maybeSingle<HandReviewRow>();

  if (error) {
    throw new Error(error.message);
  }

  return data && isStoredAiReviewRow(data) ? fromRow(data) : null;
}

export async function findPrivateLocalHandForUserByReviewId(userId: string, reviewId: string) {
  const supabase = getHandReviewAdminClient();
  const { data, error } = await supabase.from(tableName).select("*")
    .eq("user_id", userId)
    .eq("review_id", reviewId)
    .eq("analysis_kind", "local_analysis")
    .maybeSingle<HandReviewRow>();
  if (error) throw new Error("Review could not be loaded.");
  return data && isStoredLocalReviewRow(data) ? fromRow(data) : null;
}

export async function listHandReviewsForUser(userId: string) {
  const supabase = getHandReviewAdminClient();
  const { data, error } = await supabase
    .from(tableName)
    .select("id, review_id, created_at, hand_history, review_json, grade, confidence, analysis_kind, title, local_analysis_json")
    .eq("user_id", userId)
    .or("review_json.not.is.null,analysis_kind.eq.local_analysis")
    .order("created_at", { ascending: false })
    .returns<
      Array<
        Pick<
          HandReviewRow,
          | "id"
          | "review_id"
          | "created_at"
          | "hand_history"
          | "review_json"
          | "grade"
          | "confidence"
          | "analysis_kind"
          | "title"
          | "local_analysis_json"
        >
      >
    >();

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).filter((row) => isStoredAiReviewRow(row) || isStoredLocalReviewRow(row)).map(toUserHistoryItem);
}


export async function getLeakTrackerForUser(userId: string) {
  const supabase = getHandReviewAdminClient();
  const { data, error } = await supabase.from(tableName)
    .select("review_id, created_at, hand_history, review_source, decision_theme")
    .eq("user_id", userId)
    .not("review_json", "is", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const evidence: LeakEvidence[] = (data ?? []).map((row) => ({
    reviewId: row.review_id,
    createdAt: row.created_at,
    title: buildHandTitle(row.hand_history),
    source: row.review_source === "hand_history" || row.review_source === "demo" ? row.review_source : null,
    decisionTheme: row.decision_theme as DecisionTheme | null,
  }));
  return buildLeakTracker(evidence);
}
function getHandReviewServerClient() {
  const supabaseUrl = getSupabaseUrl();
  const supabaseKey = getSupabaseServiceRoleKey();

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase hand review server access is not configured.");
  }

  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function getHandReviewAdminClient() {
  const supabaseUrl = getSupabaseUrl();
  const serviceRoleKey = getSupabaseServiceRoleKey();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase hand review admin access is not configured.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function fromRow(row: HandReviewRow): PersistedHandReview {
  return {
    id: row.id,
    reviewId: row.review_id,
    createdAt: row.created_at,
    handHistory: row.hand_history,
    report: row.review_json,
    localAnalysis: row.local_analysis_json,
    analysisKind: row.analysis_kind ?? "ai_review",
    title: row.title ?? undefined,
    sourcePage: row.source_page,
    userAgent: row.user_agent ?? undefined,
    aiVersion: row.ai_version,
    reviewSource: row.review_source,
    userId: row.user_id ?? undefined,
  };
}

export function isStoredAiReviewRow<T extends { review_json: CoachingReport | null }>(
  row: T,
): row is T & { review_json: CoachingReport } {
  return row.review_json !== null && typeof row.review_json === "object";
}

function isStoredLocalReviewRow(row: Pick<HandReviewRow, "analysis_kind" | "review_json" | "local_analysis_json">) {
  return row.analysis_kind === "local_analysis" && row.review_json === null && row.local_analysis_json?.version === 1;
}

function toUserHistoryItem(
  row: Pick<
    HandReviewRow,
    "id" | "review_id" | "created_at" | "hand_history" | "review_json" | "grade" | "confidence" | "analysis_kind" | "title" | "local_analysis_json"
  >,
): UserReviewHistoryItem {
  const report = row.review_json;
  const isLocal = row.analysis_kind === "local_analysis";

  return {
    id: row.id,
    reviewId: row.review_id,
    createdAt: row.created_at,
    created_at: row.created_at,
    title: row.title || buildHandTitle(row.hand_history),
    platform: detectHandHistoryPlatform(row.hand_history).platform,
    grade: isLocal ? "Local" : row.grade ?? report?.grade ?? "N/A",
    confidence: isLocal ? 0 : row.confidence ?? Math.round(report?.confidence ?? 0),
    leak: isLocal ? "Mathematical facts only." : report?.leak || report?.biggestMistake || "No main leak recorded.",
    mistake: isLocal ? "No AI coaching was generated." : report?.biggestMistake || "No key mistake recorded.",
    summary: isLocal ? `Local Analysis · ${row.local_analysis_json?.summary?.street ?? "Saved hand"}` : report?.keyLesson || "Review saved.",
    analysisKind: isLocal ? "local_analysis" : "ai_review",
  };
}

function buildHandTitle(handHistory: string) {
  const firstMeaningfulLine =
    handHistory
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "";

  if (!firstMeaningfulLine) {
    return "Poker Hand Review";
  }

  return firstMeaningfulLine.length > 82
    ? `${firstMeaningfulLine.slice(0, 79)}...`
    : firstMeaningfulLine;
}

function getSupabaseUrl() {
  return normalizeSupabaseProjectUrl(readRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL"));
}

function getSupabaseServiceRoleKey() {
  return readRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY");
}

function normalizeSupabaseProjectUrl(value: string | undefined) {
  const rawUrl = value?.trim();

  if (!rawUrl) {
    return undefined;
  }

  const parsedUrl = new URL(rawUrl);

  if (parsedUrl.protocol !== "https:" || !parsedUrl.hostname.endsWith(".supabase.co")) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be exactly https://<project>.supabase.co.");
  }

  return parsedUrl.origin;
}

function readRuntimeEnv(name: string) {
  return process.env[name]?.trim();
}

function logHandReviewInsertPayload(payload: {
  review_id: string;
  hand_history: string;
  review_json: CoachingReport;
  grade: string;
  confidence: number;
  difficulty: string;
  source_page: string;
  user_agent: string | null;
  user_id: string | null;
  ai_version: string;
  review_source: "hand_history" | "demo" | null;
  decision_theme: DecisionTheme | null;
  is_internal: boolean;
}) {
  if (process.env.NODE_ENV === "production") {
    return;
  }

  console.info("[Kevixo hand review insert payload]", {
    difficulty: payload.difficulty,
    grade: payload.grade,
    has_user: Boolean(payload.user_id),
    is_internal: payload.is_internal,
    review_source: payload.review_source,
  });
}
