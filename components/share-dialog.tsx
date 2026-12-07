"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { trackSharePlatformClicked } from "@/lib/analytics";
import { buildPlatformShareUrl, getShareMessage, sharePlatforms, type ShareSourceType } from "@/lib/social-share";

type ShareDialogProps = {
  open: boolean;
  onClose: () => void;
  sourceType: ShareSourceType;
  publicUrl?: string;
  title: string;
  toolName?: string;
  previewSvg?: string;
  previewState?: "loading" | "ready" | "error";
  onRetryPreview?: () => void;
  onDownloadImage?: () => Promise<void>;
  onCreateImageFile?: () => Promise<File>;
  nativeShareAvailable?: boolean;
  authorizationState?: "private" | "creating" | "public" | "revoking" | "error";
  authorizationError?: string;
  onCreatePublicLink?: () => Promise<void>;
  onDisablePublicLink?: () => Promise<void>;
};

export function ShareDialog({ open, onClose, sourceType, publicUrl, title, toolName, previewSvg, previewState = "ready", onRetryPreview, onDownloadImage, onCreateImageFile, nativeShareAvailable, authorizationState = "public", authorizationError, onCreatePublicLink, onDisablePublicLink }: ShareDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState("Ready to share.");
  const [manualLink, setManualLink] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const message = getShareMessage(sourceType);
  const supportsNativeShare = nativeShareAvailable ?? (typeof navigator !== "undefined" && Boolean(navigator.share));
  const isPublic = sourceType === "free_tool" || authorizationState === "public";
  const platformLinks = useMemo(() => publicUrl && isPublic ? sharePlatforms.map((platform) => ({ ...platform, href: buildPlatformShareUrl(platform.id, { url: publicUrl, text: message, title }) })) : [], [isPublic, message, publicUrl, title]);
  const previewUrl = useMemo(() => previewSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(previewSvg)}` : "", [previewSvg]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab") return;
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled])') ?? []);
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => { document.removeEventListener("keydown", handleKeyDown); document.body.style.overflow = oldOverflow; previouslyFocused?.focus(); };
  }, [onClose, open]);

  if (!open) return null;

  async function copyLink() {
    if (!publicUrl || !isPublic) return;
    try { await navigator.clipboard.writeText(publicUrl); setManualLink(false); setStatus("Link copied."); }
    catch { setManualLink(true); setStatus("Copy failed. Select the link below and copy it manually."); }
  }

  async function downloadImage() {
    if (!onDownloadImage || downloading) return;
    setDownloading(true);
    try { await onDownloadImage(); setStatus("Image downloaded."); }
    catch { setStatus("Image download failed. Please try again."); }
    finally { setDownloading(false); }
  }

  async function nativeShare() {
    if (!navigator.share || !publicUrl || !isPublic) return;
    try {
      if (onCreateImageFile) {
        const file = await onCreateImageFile();
        if (navigator.canShare?.({ files: [file] })) { await navigator.share({ title, text: message, url: publicUrl, files: [file] }); setStatus("Sharing options opened."); return; }
      }
      await navigator.share({ title, text: message, url: publicUrl });
      setStatus("Sharing options opened.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") { setStatus("Sharing cancelled."); return; }
      setStatus("Sharing options are unavailable. Copy the link instead.");
    }
  }

  const content = <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/78 p-0 backdrop-blur-sm sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="share-dialog-title" data-clarity-mask="true" className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-slate-700 bg-[#07111f] shadow-[0_24px_100px_rgba(0,0,0,.65)] sm:max-h-[90vh] sm:rounded-3xl">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4 sm:px-6">
        <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-primary">Kevixo sharing</p><h2 id="share-dialog-title" className="mt-1 text-xl font-semibold text-white">{sourceType === "free_tool" ? "Share this tool" : "Share your poker review"}</h2></div>
        <button ref={closeRef} type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full border border-slate-700 text-xl text-slate-300 hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label="Close share dialog">×</button>
      </div>
      <div className="overflow-y-auto px-5 py-5 sm:px-6">
        {sourceType === "free_tool" ? <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5"><p className="font-semibold text-white">{title}</p><p className="mt-2 text-sm leading-6 text-slate-300">This link opens the calculator; it does not save or restore your current inputs or results.</p></div> : previewState === "error" ? <div className="grid aspect-[1200/630] place-items-center rounded-2xl border border-amber-300/25 bg-amber-300/5 p-6 text-center"><div><p className="font-semibold text-amber-100">Preview unavailable</p><p className="mt-2 text-sm text-slate-300">Retry the private image preview or continue without it.</p>{onRetryPreview ? <Button type="button" variant="secondary" className="mt-4" onClick={onRetryPreview}>Retry preview</Button> : null}</div></div> : <div aria-label="Preview of the public review summary" className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-inner"><div className="relative aspect-[1200/630] w-full">{previewState === "ready" && previewUrl ? <Image unoptimized fill src={previewUrl} alt="Preview of the public review summary" className="object-contain" /> : <div className="grid h-full place-items-center text-sm text-slate-400">Generating preview…</div>}</div></div>}
        {isPublic && publicUrl ? <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/55 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Public link</p><p className="mt-2 break-all text-sm text-slate-200">{publicUrl}</p><p className="mt-2 text-xs leading-5 text-slate-400">{sourceType === "free_tool" ? "Only the public tool page is shared. Your cards, ranges, and calculations stay in this browser." : "Anyone with the link can view the shared summary. Private hand history, feedback, mathematical analysis, and What-If scenarios are not included."}</p></div> : <div className="mt-4 rounded-xl border border-slate-700 bg-slate-950/55 p-4"><p className="font-semibold text-white">This review is private</p><p className="mt-2 text-sm text-slate-300">Only you can access this review.</p>{authorizationError ? <p className="mt-2 text-sm text-amber-200">{authorizationError}</p> : null}<Button type="button" className="mt-4" disabled={authorizationState === "creating"} onClick={() => void onCreatePublicLink?.()}>{authorizationState === "creating" ? "Creating link…" : authorizationState === "error" ? "Retry" : "Create public link"}</Button></div>}
        <div className="mt-5 grid grid-cols-4 gap-3">
          {isPublic ? <>
          <ShareAction mark="⌘" label="Copy Link" onClick={() => void copyLink()} />
          {platformLinks.slice(0, 3).map((platform) => <ShareLink key={platform.id} {...platform} sourceType={sourceType} toolName={toolName} />)}
          {platformLinks.slice(3).map((platform) => <ShareLink key={platform.id} {...platform} sourceType={sourceType} toolName={toolName} />)}
          </> : null}
          {onDownloadImage ? <ShareAction mark="↓" label="Download Image" disabled={downloading} onClick={() => void downloadImage()} /> : null}
        </div>
        {manualLink ? <label className="mt-4 block text-sm font-semibold text-slate-200">Copy this link manually<input readOnly value={publicUrl} onFocus={(event) => event.currentTarget.select()} className="mt-2 min-h-11 w-full rounded-lg border border-amber-300/30 bg-slate-950 px-3 font-normal text-slate-200" /></label> : null}
        {supportsNativeShare && isPublic ? <Button type="button" variant="secondary" className="mt-5 w-full" onClick={() => void nativeShare()}>More sharing options</Button> : null}
        {sourceType !== "free_tool" && isPublic && onDisablePublicLink ? <Button type="button" variant="secondary" className="mt-3 w-full" disabled={authorizationState === "revoking"} onClick={() => void onDisablePublicLink()}>{authorizationState === "revoking" ? "Disabling…" : "Disable public link"}</Button> : null}
        {sourceType !== "free_tool" && isPublic && onDisablePublicLink ? <p className="mt-3 text-center text-xs leading-5 text-slate-500">Disabling stops Kevixo from serving this page and image. Copies or screenshots saved elsewhere cannot be recalled.</p> : null}
        <p className="mt-4 text-center text-sm text-slate-400" role="status" aria-live="polite">{status}</p>
      </div>
    </div>
  </div>;
  return typeof document === "undefined" ? content : createPortal(content, document.body);
}

function ShareLink({ href, id, label, mark, sourceType, toolName }: { href: string; id: string; label: string; mark: string; sourceType: ShareSourceType; toolName?: string }) {
  function openShareComposer() {
    trackSharePlatformClicked(id, sourceType, toolName);
    window.open(href, "_blank", "noopener,noreferrer");
  }

  return <button type="button" onClick={openShareComposer} className="group flex min-w-0 flex-col items-center gap-2 rounded-xl px-1 py-2 text-center text-[11px] font-semibold text-slate-300 hover:bg-slate-800/60 hover:text-white focus-visible:outline-2 focus-visible:outline-primary"><span className="grid h-11 w-11 place-items-center rounded-full border border-slate-700 bg-slate-950 text-sm font-black text-primary group-hover:border-primary/50">{mark}</span><span className="min-h-7 max-w-full leading-3">{label}</span></button>;
}

function ShareAction({ disabled, label, mark, onClick }: { disabled?: boolean; label: string; mark: string; onClick: () => void }) {
  return <button type="button" disabled={disabled} onClick={onClick} className="group flex min-w-0 flex-col items-center gap-2 rounded-xl px-1 py-2 text-center text-[11px] font-semibold text-slate-300 hover:bg-slate-800/60 hover:text-white focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"><span className="grid h-11 w-11 place-items-center rounded-full border border-slate-700 bg-slate-950 text-base font-black text-primary group-hover:border-primary/50">{mark}</span><span className="min-h-7 max-w-full leading-3">{label}</span></button>;
}
