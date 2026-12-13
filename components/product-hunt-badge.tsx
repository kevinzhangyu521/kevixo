"use client";

import { ExternalBrandBadge } from "@/components/external-brand-badge";
import { trackProductHuntBadgeClick } from "@/lib/analytics";
import {
  PRODUCT_HUNT_BADGE_IMAGE_URL,
  PRODUCT_HUNT_URL,
} from "@/lib/product-hunt";

export function ProductHuntBadge() {
  return (
    <ExternalBrandBadge
      href={PRODUCT_HUNT_URL}
      src={PRODUCT_HUNT_BADGE_IMAGE_URL}
      alt="View Kevixo on Product Hunt"
      width={250}
      height={54}
      imageClassName="h-auto w-[200px] max-w-full"
      onClick={trackProductHuntBadgeClick}
    />
  );
}
