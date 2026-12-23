import type { Metadata } from "next";
import { PokerPotOddsCalculator } from "@/components/free-poker-tools";
import { ToolPageShell, ToolStructuredData } from "@/components/tool-page-shell";

const url = "https://www.kevixo.com/poker-pot-odds-calculator";
const title = "Free Poker Pot Odds Calculator | Required Equity | Kevixo";
const description = "Calculate poker pot odds, break-even required equity and optional equity edge from the current pot and call amount. Free, no sign-up.";
const faqs = [
  {
    "question": "How are pot odds calculated?",
    "answer": "Required equity is call amount divided by the final pot, including the call: call / (current pot + call)."
  },
  {
    "question": "Are pot odds the same as hand equity?",
    "answer": "No. Pot odds are the price offered by the pot; equity estimates pot share under stated assumptions."
  },
  {
    "question": "Does a positive equity edge guarantee a call?",
    "answer": "No. Future action, rake, range accuracy, tournament factors and realization may matter. This compares a threshold, not a complete strategy."
  },
  {
    "question": "Is this tool free?",
    "answer": "Yes. No account or AI credit is required. The tool runs locally in your browser for completed-hand study."
  }
];
const relatedTools = [
  {
    "href": "/poker-equity-calculator",
    "label": "Estimate equity under explicit assumptions"
  },
  {
    "href": "/poker-outs-calculator",
    "label": "Compare river improvement and equity"
  },
  {
    "href": "/poker-hand-replayer",
    "label": "Find the recorded pot and call"
  }
];

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: url },
  openGraph: {
    title, description, url, siteName: "Kevixo", type: "website",
    images: [{ url: "https://www.kevixo.com/brand/og-image.png", width: 1200, height: 630, alt: "Kevixo Poker Pot Odds Calculator" }],
  },
};

export default function Page() {
  return <>
    <ToolStructuredData url={url} name="Kevixo Poker Pot Odds Calculator" description={description} faqs={faqs} />
    <ToolPageShell title="Free Poker Pot Odds Calculator" eyebrow="Call Threshold" description="Enter the current pot and amount you need to call. Calculate the break-even equity threshold and optionally compare it with an assumed hand equity."
      steps={["Enter the pot before your call, including the opponent wager you face.", "Enter the amount required to call.", "Optionally enter your assumed equity and compare it with the required threshold."]}
      example="Facing a $25 call into a current $75 pot creates a $100 final pot after calling. Required equity is $25 / $100 = 25%; an assumed 40% equity has a 15 percentage-point edge over that threshold." boundary="This is a price and threshold comparison, not a complete expected-value model or strategic call recommendation. Rake, future action, range accuracy, tournaments and realization can change interpretation." faqs={faqs} relatedTools={relatedTools}>
      <PokerPotOddsCalculator />
    </ToolPageShell>
  </>;
}
