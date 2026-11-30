"use client";

import { useState } from "react";
import { trackProductHuntBadgeClick } from "@/lib/analytics";
import {
  PRODUCT_HUNT_BADGE_IMAGE_URL,
  PRODUCT_HUNT_URL,
} from "@/lib/product-hunt";

export function ProductHuntBadge() {
  const [imageFailed, setImageFailed] = useState(false);

  if (imageFailed) {
    return null;
  }

  return (
    <a
      href={PRODUCT_HUNT_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="View Kevixo on Product Hunt"
      className="mt-6 block w-fit max-w-full rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
      onClick={trackProductHuntBadgeClick}
    >
      {/* Product Hunt requires its official hosted badge artwork. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={PRODUCT_HUNT_BADGE_IMAGE_URL}
        alt="Kevixo - AI Poker Hand Analyzer & Personal Poker Coach | Product Hunt"
        width={250}
        height={54}
        loading="lazy"
        decoding="async"
        className="h-auto max-w-full"
        onError={() => setImageFailed(true)}
      />
    </a>
  );
}
