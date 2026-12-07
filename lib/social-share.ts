export type SharePlatform = "x" | "reddit" | "linkedin" | "facebook" | "telegram" | "whatsapp";
export type ShareSourceType = "review" | "demo" | "free_tool";

type SharePayload = { url: string; text: string; title: string };

export const sharePlatforms: Array<{ id: SharePlatform; label: string; mark: string }> = [
  { id: "x", label: "X", mark: "X" },
  { id: "reddit", label: "Reddit", mark: "r/" },
  { id: "linkedin", label: "LinkedIn", mark: "in" },
  { id: "facebook", label: "Facebook", mark: "f" },
  { id: "telegram", label: "Telegram", mark: "➤" },
  { id: "whatsapp", label: "WhatsApp", mark: "◉" },
];

export function getShareMessage(sourceType: ShareSourceType) {
  return sourceType === "free_tool"
    ? "Explore poker math with Kevixo's free visual poker tools."
    : "I reviewed a poker hand with Kevixo. Explore the visual breakdown and key learning points.";
}

export function buildPlatformShareUrl(platform: SharePlatform, payload: SharePayload) {
  const { url, text, title } = payload;
  const query = new URLSearchParams();

  switch (platform) {
    case "x":
      query.set("text", text);
      query.set("url", url);
      return `https://x.com/intent/tweet?${query}`;
    case "reddit":
      query.set("url", url);
      query.set("title", title);
      return `https://www.reddit.com/submit?${query}`;
    case "linkedin":
      query.set("url", url);
      return `https://www.linkedin.com/sharing/share-offsite/?${query}`;
    case "facebook":
      query.set("u", url);
      return `https://www.facebook.com/sharer/sharer.php?${query}`;
    case "telegram":
      query.set("url", url);
      query.set("text", text);
      return `https://t.me/share/url?${query}`;
    case "whatsapp":
      query.set("text", `${text} ${url}`);
      return `https://wa.me/?${query}`;
  }
}
