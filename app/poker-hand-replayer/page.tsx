import type { Metadata } from "next";
import { PokerHandReplayerTool } from "@/components/free-poker-tools";
import { ToolPageShell, ToolStructuredData } from "@/components/tool-page-shell";

const url = "https://www.kevixo.com/poker-hand-replayer";
const title = "Free Poker Hand Replayer | Visual Hand History Replay | Kevixo";
const description = "Paste a completed supported poker hand history and replay cards, stacks, betting actions, pot development and decision-time math in your browser. No sign-up.";
const faqs = [
  {
    "question": "Does replaying a hand use an AI analysis credit?",
    "answer": "No. Playback and parsing run locally without requesting an AI coaching report."
  },
  {
    "question": "Can I replay a hand from a screenshot?",
    "answer": "No screenshot OCR is provided. Paste a supported completed text history or load the built-in example."
  },
  {
    "question": "What happens with missing data?",
    "answer": "Unknown or unsupported information is shown as unavailable. Kevixo does not invent cards, actions, stacks, or results."
  },
  {
    "question": "Is this tool free?",
    "answer": "Yes. No account or AI credit is required. The tool runs locally in your browser for completed-hand study."
  }
];
const relatedTools = [
  {
    "href": "/hand-history-review",
    "label": "Hand history review guide"
  },
  {
    "href": "/poker-pot-odds-calculator",
    "label": "Check the price of a call"
  },
  {
    "href": "/poker-equity-calculator",
    "label": "Study heads-up equity"
  }
];

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: url },
  openGraph: {
    title, description, url, siteName: "Kevixo", type: "website",
    images: [{ url: "https://www.kevixo.com/brand/og-image.png", width: 1200, height: 630, alt: "Kevixo Poker Hand Replayer" }],
  },
};

export default function Page() {
  return <>
    <ToolStructuredData url={url} name="Kevixo Poker Hand Replayer" description={description} faqs={faqs} />
    <ToolPageShell title="Free Poker Hand Replayer" eyebrow="Visual Replay Lab" description="Paste a supported completed Texas Hold'em hand history to replay the table, action timeline, pot growth and stacks. Inspect recorded decisions and mathematical facts without a new AI report."
      steps={["Paste a completed supported text hand history or choose Load Example.", "Use replay controls to play, pause, step through actions or jump between streets.", "Inspect pot growth, stacks and mathematical facts at the selected recorded decision."]}
      example="Load the built-in River Bluff Catch example. The recorded actions reconstruct a $47.25 pre-rake pot, $1.40 rake and $45.85 award; the replay separates the pot from the final award." boundary="The replay is limited to supported completed histories. Unknown and unsupported information is unavailable rather than guessed. It is not live table assistance, screenshot OCR or a solver." faqs={faqs} relatedTools={relatedTools}>
      <PokerHandReplayerTool />
    </ToolPageShell>
  </>;
}
