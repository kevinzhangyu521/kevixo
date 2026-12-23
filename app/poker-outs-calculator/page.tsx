import type { Metadata } from "next";
import { PokerOutsCalculator } from "@/components/free-poker-tools";
import { ToolPageShell, ToolStructuredData } from "@/components/tool-page-shell";

const url = "https://www.kevixo.com/poker-outs-calculator";
const title = "Free Poker Outs Calculator | Turn to River Explorer | Kevixo";
const description = "Explore legal river cards, made-hand improvements, potentially dirty outs and range-conditioned equity. Free Texas Hold'em turn-to-river browser calculator.";
const faqs = [
  {
    "question": "Is every improving card a clean out?",
    "answer": "No. A card can improve Hero's hand while still losing against part of the opponent range."
  },
  {
    "question": "What does conditional equity mean?",
    "answer": "Hero's equity after a particular river card measured against selected opponent combinations that remain legal."
  },
  {
    "question": "Does this calculate two streets at once?",
    "answer": "No. It focuses on turn-to-river analysis and does not claim a flop-to-river clean-outs percentage."
  },
  {
    "question": "Is this tool free?",
    "answer": "Yes. No account or AI credit is required. The tool runs locally in your browser for completed-hand study."
  }
];
const relatedTools = [
  {
    "href": "/poker-equity-calculator",
    "label": "Compare overall hand equity"
  },
  {
    "href": "/poker-range-calculator",
    "label": "Set an opponent range"
  },
  {
    "href": "/poker-pot-odds-calculator",
    "label": "Calculate required equity"
  }
];

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: url },
  openGraph: {
    title, description, url, siteName: "Kevixo", type: "website",
    images: [{ url: "https://www.kevixo.com/brand/og-image.png", width: 1200, height: 630, alt: "Kevixo Poker Outs Calculator" }],
  },
};

export default function Page() {
  return <>
    <ToolStructuredData url={url} name="Kevixo Poker Outs Calculator" description={description} faqs={faqs} />
    <ToolPageShell title="Free Poker Outs Calculator" eyebrow="Turn to River" description="Enter Hero cards and a four-card turn board plus an opponent range. Compare each legal river, hand-category improvement and equity against the remaining opponent combinations."
      steps={["Choose Hero's two cards and the four-card turn board.", "Clear or edit the equally weighted opponent range.", "Calculate and inspect each legal river, improvement label, conditional equity and improvement probability."]}
      example="Set Hero Qs Js on Ts 8s 2d 4c, clear the range and select only AA. River 9h makes a queen-high straight (100% conditional equity against this selected AA range). That does not imply the same river beats every possible opponent range." boundary="Turn-to-river only, not a two-street flop-to-river clean-outs calculator. Improving hand category is not the same as winning, and river probabilities are conditioned on the selected opponent combinations." faqs={faqs} relatedTools={relatedTools}>
      <PokerOutsCalculator />
    </ToolPageShell>
  </>;
}
