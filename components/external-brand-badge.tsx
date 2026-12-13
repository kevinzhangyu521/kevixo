"use client";

import { useState } from "react";

type ExternalBrandBadgeProps = {
  alt: string;
  height: number;
  href: string;
  imageClassName?: string;
  onClick?: () => void;
  src: string;
  width: number;
};

export function ExternalBrandBadge({
  alt,
  height,
  href,
  imageClassName = "h-auto max-w-full",
  onClick,
  src,
  width,
}: ExternalBrandBadgeProps) {
  const [imageFailed, setImageFailed] = useState(false);

  if (imageFailed) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={alt}
      className="block w-fit max-w-full rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
      onClick={onClick}
    >
      {/* Official hosted badge artwork; no third-party script is loaded. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className={imageClassName}
        onError={() => setImageFailed(true)}
      />
    </a>
  );
}
