export const PRODUCT_HUNT_LAUNCH_AT = "2026-12-08T08:01:00.000Z";

export const PRODUCT_HUNT_URL =
  "https://www.producthunt.com/products/kevixo?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-kevixo";

export const PRODUCT_HUNT_BADGE_IMAGE_URL =
  "https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1337299&theme=dark&t=1796055138219";

export function isProductHuntBadgeVisible(
  enabled = process.env.PRODUCT_HUNT_BADGE_ENABLED,
  now = new Date(),
) {
  const currentTime = now.getTime();

  return (
    enabled === "true" &&
    Number.isFinite(currentTime) &&
    currentTime >= Date.parse(PRODUCT_HUNT_LAUNCH_AT)
  );
}
