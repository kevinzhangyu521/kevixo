import type { Metadata } from "next";
import { PokerRangeCalculator } from "@/components/free-poker-tools";
import { ToolPageShell, ToolStructuredData } from "@/components/tool-page-shell";

const url = "https://www.kevixo.com/poker-range-calculator";
const title = "Free Poker Range Calculator | 13x13 Range Matrix | Kevixo";
const description = "Build a Texas Hold'em range in a 13x13 starting-hand matrix. Count selected, blocked and effective combinations. Free browser range calculator without sign-up.";
const faqs = [
  {
    "question": "Why are there 1,326 combinations?",
    "answer": "There are C(52,2), or 1,326, distinct two-card Hold'em starting combinations before removing known cards."
  },
  {
    "question": "What is an effective combination?",
    "answer": "It remains possible after removing cards already known in Hero's hand or on the board."
  },
  {
    "question": "Are the colors GTO frequencies?",
    "answer": "No. Colors distinguish pairs, suited and offsuit hands and selection state; they do not show optimal play probabilities."
  },
  {
    "question": "Is this tool free?",
    "answer": "Yes. No account or AI credit is required. The tool runs locally in your browser for completed-hand study."
  }
];
const relatedTools = [
  {
    "href": "/poker-equity-calculator",
    "label": "Calculate hand-versus-range equity"
  },
  {
    "href": "/poker-outs-calculator",
    "label": "Explore river cards against a range"
  },
  {
    "href": "/blog/gto-poker-strategy",
    "label": "Read the GTO study guide"
  }
];

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: url },
  openGraph: {
    title, description, url, siteName: "Kevixo", type: "website",
    images: [{ url: "https://www.kevixo.com/brand/og-image.png", width: 1200, height: 630, alt: "Kevixo Poker Range Calculator" }],
  },
};

export default function Page() {
  return <>
    <ToolStructuredData url={url} name="Kevixo Poker Range Calculator" description={description} faqs={faqs} />
    <ToolPageShell title="Free Poker Range Calculator" eyebrow="169-Hand Matrix" description="Choose starting-hand classes in a 13-by-13 Texas Hold'em matrix. Add known Hero or board cards to see how blockers remove legal opponent combinations."
      steps={["Clear the range, then select a pair, suited or offsuit hand class in the 169-cell matrix.", "Optionally add known Hero or board cards as blockers.", "Read selected, blocked and effective combination counts and the selected range percentage of 1,326 initial combinations."]}
      example="Clear the range and select only AA. With no known cards there are six selected AA combinations. Enter As as a known card: three AA combinations remain effective and three are blocked. Selected range percentage remains 6 / 1,326 = 0.45%." boundary="Range classes are selected or not selected, not solver strategy weights or recommendations. The displayed range percentage uses initial selected combinations; blockers affect effective combination counts separately." faqs={faqs} relatedTools={relatedTools}>
      <PokerRangeCalculator />
    </ToolPageShell>
  </>;
}
