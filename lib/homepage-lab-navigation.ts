// The signed-out homepage owns these fragments. Existing tool routes stay unchanged.
export const HOME_LAB_TARGETS = {
  replay: "#sample-hand",
  equity: "#sample-hand-equity",
  "what-if": "#sample-hand-what-if",
} as const;

export type HomeLab = keyof typeof HOME_LAB_TARGETS;

export function getHomeLabFromFragment(): HomeLab {
  const hash = window.location.hash;
  if (hash === HOME_LAB_TARGETS.equity) return "equity";
  if (hash === HOME_LAB_TARGETS["what-if"]) return "what-if";
  return "replay";
}

export function watchHomeLabFragment(notify: () => void) {
  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
  };
}

export const defaultHomeLab = (): HomeLab => "replay";
export const noHomeLabSubscription = () => () => {};
