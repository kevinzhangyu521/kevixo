import { blogArticles, getBlogArticle } from "@/lib/blog";

export type SeoLandingPage = {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  category: string;
  heroTitle: string;
  heroDescription: string;
  whyTitle: string;
  whyParagraphs: string[];
  howItWorks: Array<{
    title: string;
    description: string;
  }>;
  studyNotes: {
    title: string;
    paragraphs: string[];
  };
  benefits: Array<{
    title: string;
    description: string;
  }>;
  relatedArticleSlugs: string[];
  faqs: Array<{
    question: string;
    answer: string;
  }>;
};

export const seoLandingPages = [
  {
    slug: "hand-history-review",
    title: "Hand History Review",
    metaTitle: "Hand History Review | Free Poker Replay & Math | Kevixo",
    metaDescription:
      "Review poker hand histories with free visual replay and decision-time math. AI coaching is currently paused.",
    category: "Hand History Study",
    heroTitle: "Review a poker hand history with free replay.",
    heroDescription:
      "Paste a text-based poker hand history. Enter a poker hand manually. Explore a built-in demo. Free Local Analysis reconstructs recorded actions and math. AI coaching is currently paused.",
    whyTitle: "Why hand history review matters",
    whyParagraphs: [
      "A hand history is more than a record of who won the pot. It is the most reliable way to study a poker decision after the session ends. Memory often removes the details that matter: the exact stack depth, the preflop action, the size of a turn bet, or which player had position. A full hand history keeps those details intact so the review can be honest.",
      "Kevixo reconstructs a supported text hand history as a visual replay. Instead of relying on memory, inspect recorded streets, pot growth and stacks; use the math tools to make your own notes. The hand history remains the source of truth.",
      "Good hand history review helps you avoid results-oriented thinking. If the pot went your way, your decision may still have been thin. If the pot went against you, your decision may still have been sound. Study the recorded facts and explicit range assumptions rather than expecting a verdict.",
      "For players building a study routine, reviewing one hand history at a time is realistic. You do not need a huge database to start learning. Pick one hand, understand the turning point, write down the lesson, and repeat after the next session. Over time, those reviews reveal personal patterns that are difficult to see in the moment.",
    ],
    howItWorks: [
      {
        title: "Collect the full hand",
        description:
          "Designed for post-session poker hand review. Use a hand history with seats, stacks, blinds, hole cards, streets, actions, bet sizes, and final action.",
      },
      {
        title: "Replay and check the facts",
        description:
          "Local Analysis reconstructs recorded actions, shows pot development and highlights a decision-time math snapshot when supported.",
      },
      {
        title: "Write your own study lesson",
        description:
          "Use evidence from the replay and your own checklist to turn one hand into a specific study question.",
      },
    ],
    studyNotes: {
      title: "How to prepare a hand history for a better review",
      paragraphs: [
        "Free local analysis, not a GTO solver. Kevixo calculates facts and equity under selected assumptions; it does not generate a new AI coaching report while the service is paused.",
        "A good hand history review starts with clean input. Check who posted the blinds, stack depth, Hero cards, board and recorded actions. Missing data is reported instead of invented.",
        "Choose hands with meaningful decisions such as a continuation bet, a barrel with a draw, a thin value question, or bluff-catching. Use recorded actions, pot odds and assumptions to explore them.",
        "When you study the replay, compare the math to your in-game thought process. Did you notice the same blocker? Was the bet size understood as a fraction of the pot? The goal is to study the decision, not obtain a guaranteed answer.",
        "Over time, hand history review becomes a personal database of decisions. You may notice that the hands you submit are not random. They cluster around uncomfortable spots: rivers, three-bet pots, paired boards, or missed value. That clustering is useful. It tells you what part of your game wants attention before the results make the problem more expensive.",
        "Another benefit is accountability. A hand history records what happened, not how the hand felt afterward. Refer to actual bet and pot sizes and avoid inventing missing values.",
        "A grounded approach lets you see the facts separately from your own strategy assumptions.",
      ],
    },
    benefits: [
      {
        title: "Complete context",
        description:
          "Hand histories preserve the details needed for accurate review, including position, stacks, streets, and sizing.",
      },
      {
        title: "Less emotional review",
        description:
          "Study the decision process instead of only reacting to the river card or showdown result.",
      },
      {
        title: "Personal leak tracking",
        description:
          "Repeated reviews make it easier to notice if the same mistake appears across several sessions.",
      },
      {
        title: "Better post-session routine",
        description:
          "Review one hand while the session is fresh and turn it into a study note before details fade.",
      },
      {
        title: "Beginner-friendly replay",
        description:
          "Free tools make equity, pot odds and blockers explicit without offering an optimal strategy.",
      },
    ],
    relatedArticleSlugs: [
      "poker-hand-history-guide",
      "how-to-review-poker-hands",
      "poker-hand-analysis-framework",
    ],
    faqs: [
      { question: "What is available now?", answer: "Free Local Analysis and five browser poker tools are available without an account or AI credit. AI coaching is currently paused and new Coach purchases are closed." },
      {
        question: "What should a hand history include?",
        answer:
          "A useful hand history should include seats, stack sizes, blinds, Hero hole cards, preflop action, flop, turn, river, bet sizes, and final action or showdown.",
      },
      {
        question: "Can I paste only part of a hand?",
        answer:
          "Partial hands are harder to review accurately. Kevixo works best when the complete sequence is included, because early action changes later decisions.",
      },
      {
        question: "Does Kevixo support screenshot uploads?",
        answer:
          "Screenshot OCR is not currently supported. Use a text hand history, the manual hand builder, or a built-in demo hand instead.",
      },
      {
        question: "Why does position matter in a hand history?",
        answer:
          "Position changes ranges, initiative, and postflop options. The same hand can be strong or weak depending on who acted first and who has range advantage.",
      },
      {
        question: "Can a hand history reveal leaks?",
        answer:
          "Yes. One hand can show a decision mistake, and multiple reviewed histories can reveal patterns such as overcalling, missed value, or passive turn play.",
      },
      {
        question: "How often should I review hand histories?",
        answer:
          "Start with one meaningful hand after each session. Consistency matters more than volume when building a study habit.",
      },
    ],
  },
  {
    slug: "poker-review-tool",
    title: "Poker Review Tool",
    metaTitle: "Poker Review Tool | Review Poker Decisions with Kevixo",
    metaDescription:
      "Study completed poker hands with free replay, ranges, equity and mathematical context. AI coaching is currently paused.",
    category: "Poker Study Tool",
    heroTitle: "A poker review tool built for one clear decision at a time.",
    heroDescription:
      "Use Kevixo to review recorded actions and mathematical facts, then write your own study task. AI coaching is currently paused.",
    whyTitle: "Why a focused poker review tool works",
    whyParagraphs: [
      "Many poker tools are powerful but heavy. They ask you to import databases, configure filters, study charts, or already know which spot you want to solve. That can be valuable for advanced study, but it creates friction for players who simply want to understand one difficult hand. Kevixo is intentionally focused on the single-hand review experience.",
      "A good poker review tool gives you the recorded sequence and price of the decision. Kevixo organizes supported histories for replay; you choose the strategy questions and next study task.",
      "This focus makes review more sustainable. If studying poker feels like a huge project, it is easy to skip. If the review is one hand, one leak, and one short homework task, it becomes part of the session routine. Over weeks, that small review loop can produce a much clearer picture of your decision patterns.",
      "Kevixo provides explicit mathematical assumptions through equity, pot odds, ranges and What-If tools rather than a generated verdict.",
    ],
    howItWorks: [
      {
        title: "Choose a meaningful spot",
        description:
          "Pick a hand with uncertainty, a big pot, a river decision, a missed value bet, or a line that felt uncomfortable.",
      },
      {
        title: "Replay the recorded hand",
        description:
          "Inspect pot growth, stacks, known cards and decision-time mathematics.",
      },
      {
        title: "Practice the next trigger",
        description:
          "Write your own next-time checklist using the actions and mathematical facts you observed.",
      },
    ],
    studyNotes: {
      title: "How to build a review habit that actually lasts",
      paragraphs: [
        "A repeatable review tool helps keep study manageable. Review one meaningful hand, identify one uncertainty and write one next study question.",
        "The best time to review is soon after the session, while you remember why you acted. Compare your thought process with the recorded pot size, cards and actions.",
        "Kevixo includes demo hands and free Local Analysis without requiring an account or AI report.",
        "For ongoing study, keep an independent study note for key decisions. The goal is not to collect reports; identify situations you expect to see again.",
        "A lightweight replay and math workflow helps you study one meaningful hand without managing a large database.",
        "Kevixo keeps that routine visible. The page encourages a single next action, not an endless list of study tasks. For players who want consistency, that constraint is a feature because it makes improvement easier to restart after every session.",
      ],
    },
    benefits: [
      {
        title: "Fast review workflow",
        description:
          "Move from supported text history to visual replay without a database.",
      },
      {
        title: "Decision-first layout",
        description:
          "Jump to selected recorded actions and their context.",
      },
      {
        title: "Useful for study notes",
        description:
          "Use the replay to write a concise study note and your own next action.",
      },
      {
        title: "Works with demo hands",
        description:
          "New players can test the product instantly using built-in demo hands before importing their own histories.",
      },
      {
        title: "Explicit math assumptions",
        description:
          "Kevixo shows facts and equity under selected assumptions, without producing a solver verdict.",
      },
    ],
    relatedArticleSlugs: [
      "how-to-review-poker-hands",
      "poker-hand-analysis-framework",
      "poker-analyzer",
    ],
    faqs: [
      { question: "What is available now?", answer: "Free Local Analysis and five browser poker tools are available without an account or AI credit. AI coaching is currently paused and new Coach purchases are closed." },
      {
        question: "What makes Kevixo different from a tracker?",
        answer:
          "Trackers organize large data sets. Kevixo focuses on replaying one supported history and showing decision-time math.",
      },
      {
        question: "Is this tool for cash games or tournaments?",
        answer:
          "The current review experience is best suited to No Limit Texas Hold'em hand histories. The same decision review principles can help many formats, but complete context is important.",
      },
      {
        question: "Can I use Kevixo after every session?",
        answer:
          "Yes. Reviewing one meaningful hand after each session is one of the best ways to build a repeatable improvement habit.",
      },
      {
        question: "Does Kevixo show raw JSON?",
        answer:
          "No. Local Analysis presents replay and readable mathematical facts; the archived AI demo is not a new report.",
      },
      {
        question: "Does the review include homework?",
        answer:
          "Archived AI reports may include homework. New AI coaching is paused, so create your own task from the free replay and educational guides.",
      },
      {
        question: "Do I need poker software experience?",
        answer:
          "No. You can start with a demo hand or paste a complete hand history. The page is built for a simple first-time experience.",
      },
    ],
  },
  {
    slug: "gto-poker-coach",
    title: "GTO Poker Coach",
    metaTitle: "GTO Poker Study | Range & Equity Tools, AI Coach Paused | Kevixo",
    metaDescription:
      "Explore range thinking and equity with free poker math. AI coaching is currently paused; Kevixo is not a GTO solver.",
    category: "GTO-inspired Coaching",
    heroTitle: "Study GTO concepts with free mathematical tools.",
    heroDescription:
      "Explore recorded actions, selected ranges, blockers and equity. AI coaching is currently paused; no solver output is produced.",
    whyTitle: "Why GTO ideas need practical coaching",
    whyParagraphs: [
      "GTO poker can feel intimidating because many players first meet it through charts, solver trees, and abstract frequencies. Those tools are useful, but they do not automatically teach you how to think during a real hand. A practical GTO poker coach should translate the ideas into decisions: which range has advantage, what size makes sense, what hands call, and which bluffs are believable.",
      "Kevixo offers free range and equity calculations under selected assumptions. It does not solve game trees or determine equilibrium betting frequencies.",
      "This matters because many players call without listing bluffs, bet without a purpose or miss clear value questions. Use the recorded facts to study those patterns rather than expect a live AI verdict.",
      "A GTO-inspired coach is most useful when it changes your next action. If the lesson is river bluff-catching, the next-time checklist might ask you to name value hands, list natural bluffs, and fold if the bluff list is too short. That is a practical bridge between theory and table behavior.",
    ],
    howItWorks: [
      {
        title: "Start with the real hand",
        description:
          "Replay a supported completed hand history and inspect the recorded action sequence.",
      },
      {
        title: "Translate theory into reasoning",
        description:
          "Calculate equity for explicit hand or range inputs and compare the result with the price of a call.",
      },
      {
        title: "Practice a table-ready rule",
        description:
          "Write your own checklist based on what the assumptions and recorded actions show.",
      },
    ],
    studyNotes: {
      title: "How to turn GTO ideas into table decisions",
      paragraphs: [
        "GTO language helps when connected to a specific situation. Use explicit ranges, blockers, pot odds and sizing to develop study questions; free tools do not simulate optimal strategies.",
        "For example, a river bluff-catch is not solved by saying you have top pair. The better question is whether the opponent arrives with enough missed draws or overplayed value hands for the call to perform well. That is a GTO-inspired question because it compares range composition and price, but the practical output is simple: call only when the bluff evidence is strong enough.",
        "The same approach applies to betting. Ask what worse hands could call, what better hands could fold and how a bet changes possible later decisions. Local Analysis provides the recorded facts, not a strategy verdict.",
        "Connect theory to memory through your own study notes. Write down what assumptions changed the math and what to investigate later.",
        "GTO-inspired study is not only about aggression. Compare equity and price under several plausible ranges, without treating any calculation as a universal strategy.",
        "The result is a calmer way to study theory. Instead of trying to memorize every solver branch, you can focus on one spot and ask which strategic idea matters most. That makes GTO thinking feel usable rather than distant.",
        "Use replay and mathematical examples to connect range, sizing and blocker concepts to real recorded spots.",
      ],
    },
    benefits: [
      {
        title: "Plain-language GTO concepts",
        description:
          "Learn ideas like range advantage and polarized sizing through hands you actually played.",
      },
      {
        title: "Better bluff-catching discipline",
        description:
          "Review river calls by comparing value hands, natural bluffs, blockers, and price.",
      },
      {
        title: "More purposeful sizing",
        description:
          "Understand whether a bet targets worse calls, folds out better hands, denies equity, or sets up a later street.",
      },
      {
        title: "No solver setup",
        description:
          "Use free equity, ranges and pot odds without setting up a solver tree.",
      },
      {
        title: "Study notes that stick",
        description:
          "Write a small study task yourself based on the recorded context.",
      },
    ],
    relatedArticleSlugs: [
      "gto-poker-strategy",
      "ai-poker-coach",
      "poker-hand-analysis-framework",
    ],
    faqs: [
      { question: "What is available now?", answer: "Free Local Analysis and five browser poker tools are available without an account or AI credit. AI coaching is currently paused and new Coach purchases are closed." },
      {
        question: "Is Kevixo a GTO solver?",
        answer:
          "No. Kevixo is a local replay and mathematical study tool. It does not solve equilibrium strategies.",
      },
      {
        question: "Can beginners use GTO-inspired coaching?",
        answer:
          "Yes. The free study tools and guides make the recorded actions and mathematical assumptions explicit.",
      },
      {
        question: "Will Kevixo give exact frequencies?",
        answer:
          "Kevixo provides card equity and mathematical facts, not exact solver betting frequency tables.",
      },
      {
        question: "How does this help my sessions?",
        answer:
          "Replay the recorded spot and compare assumptions to create a study note.",
      },
      {
        question: "Should I still study with solvers?",
        answer:
          "Solvers can model strategies in a defined game tree. Kevixo instead offers local review and mathematics.",
      },
      {
        question: "What makes a review GTO-inspired?",
        answer:
          "The review considers range advantage, blockers, bet sizing, value-to-bluff logic, pot odds, and how the board changes both players' ranges.",
      },
    ],
  },
  {
    slug: "poker-leak-finder",
    title: "Poker Leak Finder",
    metaTitle: "Poker Leak Finder | Review Recurring Decisions | Kevixo",
    metaDescription:
      "Study recurring poker decisions with free replay and math or revisit existing saved reviews. AI coaching is currently paused.",
    category: "Leak Detection",
    heroTitle: "Find poker leaks before they become habits.",
    heroDescription:
      "Compare recorded hands to find recurring study themes. AI coaching is currently paused; Local Analysis does not diagnose new automatic leaks.",
    whyTitle: "Why leak finding starts with one hand",
    whyParagraphs: [
      "A poker leak is not just one bad result. It is a decision pattern that quietly repeats across many sessions. You may overcall rivers, avoid thin value, bluff turns without enough equity, or check back too many flops in position. These mistakes are hard to see while playing because each hand feels unique. A poker leak finder helps connect those decisions into patterns.",
      "Start with one recorded hand and inspect the key situation yourself. Compare several hands before deciding that a recurring mistake exists. Existing signed-in reviews may contain historical leak and homework labels.",
      "Leak detection is most useful when specific. Write down value hands and natural bluffs, compare the recorded sizing with the pot, and focus on one repeatable study question.",
      "This approach is useful when you study but keep facing similar decisions. Choose one situation and compare the recorded action and assumptions across hands.",
    ],
    howItWorks: [
      {
        title: "Review a costly or uncertain hand",
        description:
          "Choose a hand where the decision felt close, emotional, expensive, or confusing.",
      },
      {
        title: "Find the likely leak",
        description:
          "Compare the recorded facts and identify a hypothesis for your own study; Local Analysis cannot diagnose an automatic leak.",
      },
      {
        title: "Write a practice question",
        description:
          "Choose a short study task yourself based on the repeated situation.",
      },
    ],
    studyNotes: {
      title: "How to recognize a leak before it gets expensive",
      paragraphs: [
        "Leaks can feel reasonable in the moment. Compare similar decisions using the recorded actions, not just outcomes. Only a repeated pattern makes a leak hypothesis stronger.",
        "Treat a single review as a clue. Compare similar river bets, assumptions and recorded prices before drawing conclusions.",
        "Practice matters as much as identifying a possible mistake. Create a short study task from your evidence.",
        "Use visual replay and explicit mathematical assumptions to test your own hypotheses. Existing saved reviews may contain historical labels, but live AI coaching is paused.",
        "The best way to use a leak finder is to stay specific. Do not try to fix every weakness in one week. Choose the leak that appears most often or costs the most in large pots, then review several hands through that lens. If the same warning keeps appearing, you have found a study theme that can guide your next sessions more effectively than a vague promise to play tighter or focus harder.",
        "This also makes progress easier to notice. When a familiar spot appears and you pause before repeating the old mistake, the leak is already weakening. The improvement may be small, but it is exactly the kind of change that compounds.",
        "A good study routine connects each hypothesis to recorded evidence and a next-session review question.",
      ],
    },
    benefits: [
      {
        title: "Study recurring themes",
        description:
          "Compare recorded decisions around overcalling, value, sizing and draws; do not interpret a local calculation as an automatic leak diagnosis.",
      },
      {
        title: "Evidence-based review",
        description:
          "Connect your hypothesis to the recorded actions instead of a generic tip.",
      },
      {
        title: "Better session focus",
        description:
          "Leave a review with one thing to watch for in your next session.",
      },
      {
        title: "Pattern building",
        description:
          "Repeated reviews can help you notice if the same leak appears across several hands.",
      },
      {
        title: "Beginner-friendly language",
        description:
          "Read educational guides and study the mathematical facts without needing solver software.",
      },
    ],
    relatedArticleSlugs: [
      "poker-mistakes-beginners",
      "poker-hand-analysis-framework",
      "how-to-review-poker-hands",
    ],
    faqs: [
      { question: "What is available now?", answer: "Free Local Analysis and five browser poker tools are available without an account or AI credit. AI coaching is currently paused and new Coach purchases are closed." },
      {
        question: "What is a poker leak?",
        answer:
          "A poker leak is a repeated decision mistake that costs expected value, such as overcalling rivers, missing value bets, or choosing poor bluff spots.",
      },
      {
        question: "Can one hand reveal a leak?",
        answer:
          "One hand can suggest a likely leak. Multiple reviews make the pattern stronger, especially when the same mistake appears in similar spots.",
      },
      {
        question: "What leaks can Kevixo find?",
        answer:
          "Archived reports may contain leak labels. Free Local Analysis does not generate new AI leak diagnoses while AI coaching is paused.",
      },
      {
        question: "Does leak detection require tracking software?",
        answer:
          "No. Use one supported history at a time, then compare your own study notes or existing saved reviews.",
      },
      {
        question: "How do I fix a poker leak?",
        answer:
          "Start with one repeatable trigger and write your own checklist after reviewing the recorded evidence.",
      },
      {
        question: "Is leak detection useful for experienced players?",
        answer:
          "Yes. Even experienced players can miss value through repeated small mistakes, especially in river decisions, bet sizing, and missed value spots.",
      },
    ],
  },
] satisfies SeoLandingPage[];

export const seoLandingSlugs = seoLandingPages.map((page) => page.slug);

export function getSeoLandingPage(slug: string) {
  return seoLandingPages.find((page) => page.slug === slug) ?? null;
}

export function getSeoLandingPageUrl(slug: string) {
  return `https://www.kevixo.com/${slug}`;
}

export function getRelatedArticles(slug: string) {
  const page = getSeoLandingPage(slug);
  const relatedArticles = page?.relatedArticleSlugs
    .map((articleSlug) => getBlogArticle(articleSlug))
    .filter((article) => article !== null);

  if (relatedArticles?.length) {
    return relatedArticles;
  }

  return blogArticles.slice(0, 3);
}
