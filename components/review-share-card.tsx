"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { ShareDialog } from "@/components/share-dialog";
import {
  trackCopyLinkClicked,
  trackImageDownloaded,
  trackShareDialogOpened,
  trackShareClicked,
} from "@/lib/analytics";
import {
  createShareCardSvg,
  getSharePath,
  getShareUrl,
  shareCardHeight,
  shareCardWidth,
  toShareReview,
  type ShareReview,
} from "@/lib/share-review";
import { saveGrowthEvent } from "@/lib/growth-client";
import type { CoachingReport } from "@/services/ai";
import { getAuthHeaders } from "@/lib/auth-client";

type ReviewShareCardProps = {
  report: CoachingReport | ShareReview;
  handHistory?: string;
  showActions?: boolean;
  isSample?: boolean;
};

export function ReviewShareCard({ report, handHistory, showActions = true, isSample = false }: ReviewShareCardProps) {
  const review = useMemo(
    () => ("keyLesson" in report && "homework" in report ? toShareReview(report as CoachingReport) : report),
    [report],
  );
  const [statusMessage, setStatusMessage] = useState("Ready to share.");
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [previewSvg, setPreviewSvg] = useState("");
  const [previewState, setPreviewState] = useState<"loading" | "ready" | "error">("loading");
  const [authorizationState, setAuthorizationState] = useState<"private" | "creating" | "public" | "revoking" | "error">(isSample ? "public" : "private");
  const [authorizationError, setAuthorizationError] = useState("");
  const [publicUrl, setPublicUrl] = useState(isSample ? getShareUrl(review.reviewId) : "");
  const sharePath = getSharePath(review.reviewId);

  function preparePreview() {
    setPreviewState("loading");
    Promise.resolve().then(() => {
      try { setPreviewSvg(createShareCardSvg(review, { isSample, handHistory })); setPreviewState("ready"); }
      catch { setPreviewSvg(""); setPreviewState("error"); }
    });
  }

  function handleShare() {
    trackShareClicked();
    trackShareDialogOpened(isSample ? "demo" : "review");
    void saveGrowthEvent("share_clicked");
    setShareDialogOpen(true);
    preparePreview();
    if (!isSample) void loadShareStatus();
  }

  async function shareRequest(method: "GET" | "POST" | "DELETE") {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) throw new Error("Sign in and save this review before creating a public link.");
    const response = await fetch(`/api/review-shares/${encodeURIComponent(review.reviewId)}`, { method, headers, cache: "no-store" });
    const payload = await response.json() as { ok?: boolean; share?: { active?: boolean; publicUrl?: string }; error?: string };
    if (!response.ok || !payload.ok) throw new Error(payload.error ?? "Sharing is temporarily unavailable.");
    return payload.share;
  }

  async function loadShareStatus() {
    try {
      const share = await shareRequest("GET");
      setPublicUrl(share?.publicUrl ?? "");
      setAuthorizationState(share?.active && share.publicUrl ? "public" : "private");
      setAuthorizationError("");
    } catch (error) {
      setAuthorizationState("private");
      setAuthorizationError(error instanceof Error ? error.message : "Sharing status is unavailable.");
    }
  }

  async function createPublicLink() {
    setAuthorizationState("creating"); setAuthorizationError("");
    try {
      const share = await shareRequest("POST");
      if (!share?.active || !share.publicUrl) throw new Error("Public link was not returned.");
      setPublicUrl(share.publicUrl); setAuthorizationState("public");
    } catch (error) { setAuthorizationState("error"); setAuthorizationError(error instanceof Error ? error.message : "Public link could not be created."); }
  }

  async function disablePublicLink() {
    if (!window.confirm("Disable this public link? Anyone using the old link will receive a not found response.")) return;
    setAuthorizationState("revoking"); setAuthorizationError("");
    try { await shareRequest("DELETE"); setPublicUrl(""); setAuthorizationState("private"); setStatusMessage("Public link disabled."); }
    catch (error) { setAuthorizationState("public"); setAuthorizationError(error instanceof Error ? error.message : "Public link could not be disabled."); }
  }

  async function handleCopyLink() {
    if (!publicUrl) { setStatusMessage("Create a public link before copying it."); return; }
    trackCopyLinkClicked();
    void saveGrowthEvent("copy_link_clicked");

    try {
      await copyText(publicUrl);
      setStatusMessage("Public review link copied.");
    } catch {
      setStatusMessage("Copy failed. Open the share page and copy the URL.");
    }
  }

  async function handleDownloadImage() {
    trackImageDownloaded();
    void saveGrowthEvent("image_downloaded");

    try {
      await downloadReviewImage(review, isSample, handHistory);
      setStatusMessage("Image downloaded.");
    } catch {
      setStatusMessage("Image download failed. Please try again.");
    }
  }

  return (
    <Card className="fade-in mt-10 overflow-hidden border-primary/25 bg-slate-950/68 p-0">
      <div className={showActions ? "grid gap-0 lg:grid-cols-[1fr_0.86fr]" : "grid gap-0"}>
        <div className="p-5 md:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle>Shareable Review</CardTitle>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                A clean summary card for Reddit, X, Discord, and poker forums.
              </p>
            </div>
            <span className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              {isSample ? "Public sample" : authorizationState === "public" ? "Public link" : "Private"}
            </span>
          </div>

          <div className="mt-5 rounded-2xl border border-slate-800 bg-[#020617] p-5 shadow-[0_24px_80px_rgba(2,6,23,0.42)]">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Image
                  src="/brand/kevixo-logo.svg"
                  alt="Kevixo"
                  width={118}
                  height={30}
                  className="h-auto w-[118px]"
                />
                <span className="hidden text-sm text-slate-500 sm:inline">{isSample ? "Kevixo Sample Analysis" : "Kevixo Coaching Review"}</span>
              </div>
              <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-3xl font-semibold leading-none text-primary">
                {review.grade}
              </div>
            </div>

            <div className="mt-6 grid gap-3">
              <ShareMetric label="Difficulty" value={`${review.difficulty}/5`} />
            </div>

            <div className="mt-5 grid gap-4">
              <ShareTextBlock label="Biggest Mistake" value={review.biggestMistake} strong />
              <ShareTextBlock label="Better Decision" value={review.betterDecision} />
              <ShareTextBlock label="Coach Note" value={review.coachNote} muted />
            </div>
          </div>
        </div>

        {showActions ? <div className="border-t border-slate-800 bg-slate-950/46 p-5 md:p-6 lg:border-l lg:border-t-0">
          <p className="text-sm font-semibold text-slate-100">Public share URL</p>
          <p className="mt-2 break-all rounded-xl border border-slate-800 bg-slate-950/64 px-3 py-3 text-sm leading-6 text-slate-400">{isSample ? sharePath : publicUrl ? new URL(publicUrl).pathname : "No public link has been created."}</p>

            <div className="mt-5 grid gap-3">
              <Button type="button" onClick={handleShare} className="shadow-[0_0_28px_rgba(59,201,255,0.16)]">
                Share
              </Button>
              <Button type="button" variant="secondary" onClick={handleCopyLink} disabled={!publicUrl}>
                Copy Link
              </Button>
              <Button type="button" variant="secondary" onClick={handleDownloadImage}>
                Download Image
              </Button>
            </div>

          <p className="mt-4 text-sm leading-6 text-slate-500" role="status" aria-live="polite">
            {statusMessage}
          </p>
        </div> : null}
      </div>
      <ShareDialog
        open={shareDialogOpen}
        onClose={() => setShareDialogOpen(false)}
        sourceType={isSample ? "demo" : "review"}
        publicUrl={publicUrl || undefined}
        title={`${isSample ? "Kevixo Sample Analysis" : "Kevixo Coaching Review"}: ${review.grade}`}
        previewSvg={previewSvg}
        previewState={previewState}
        onRetryPreview={preparePreview}
        onDownloadImage={async () => { await handleDownloadImage(); }}
        onCreateImageFile={async () => new File([await createReviewPngBlob(review, isSample, handHistory)], `kevixo-review-${review.reviewId.slice(0, 8)}.png`, { type: "image/png" })}
        authorizationState={authorizationState}
        authorizationError={authorizationError}
        onCreatePublicLink={isSample ? undefined : createPublicLink}
        onDisablePublicLink={isSample ? undefined : disablePublicLink}
      />
    </Card>
  );
}

function ShareMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/56 px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-50">{value}</p>
    </div>
  );
}

function ShareTextBlock({
  label,
  muted = false,
  strong = false,
  value,
}: {
  label: string;
  muted?: boolean;
  strong?: boolean;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/56 px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{label}</p>
      <p
        className={[
          "mt-2 leading-7",
          strong ? "text-lg font-semibold text-slate-50" : "",
          muted ? "text-slate-400" : "text-slate-200",
        ].join(" ")}
      >
        {value}
      </p>
    </div>
  );
}

async function copyText(value: string) {
  if (!navigator.clipboard) {
    throw new Error("Clipboard is unavailable.");
  }

  await navigator.clipboard.writeText(value);
}

async function downloadReviewImage(review: ShareReview, isSample = false, handHistory?: string) {
  const pngBlob = await createReviewPngBlob(review, isSample, handHistory);
  const pngUrl = URL.createObjectURL(pngBlob);

  try {
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = `kevixo-review-${review.reviewId.slice(0, 8)}.png`;
    link.click();
  } finally {
    URL.revokeObjectURL(pngUrl);
  }
}

async function createReviewPngBlob(review: ShareReview, isSample = false, handHistory?: string) {
  const svg = createShareCardSvg(review, { isSample, handHistory });
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new window.Image(); image.decoding = "async"; image.src = svgUrl; await image.decode();
    const canvas = document.createElement("canvas"); canvas.width = shareCardWidth; canvas.height = shareCardHeight;
    const context = canvas.getContext("2d"); if (!context) throw new Error("Canvas is unavailable.");
    context.drawImage(image, 0, 0);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("PNG generation failed.")), "image/png"));
  } finally { URL.revokeObjectURL(svgUrl); }
}
