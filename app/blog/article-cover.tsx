/** Editorial illustrations, not live tools or poker-solver results. */
const covers: Record<string, { alt: string; file?: string; diagram?: string }> = {
  "how-to-review-poker-hands": {
    alt: "A poker study notebook with a highlighted decision note.",
    file: "/homepage-v11/article-review.webp",
  },
  "poker-hand-history-guide": {
    alt: "A student marks a river check on a hand record and adds a question mark.",
    file: "poker-hand-history-guide",
  },
  "top-pair-facing-turn-raise": {
    alt: "The big blind checks the nine of spades, the button bets, and the big blind raises in a teaching example.",
    file: "top-pair-facing-turn-raise",
  },
  "ai-poker-coach": {
    alt: "Conceptual coaching workflow: hand history, explanation, then a study task.",
    diagram: "coach",
  },
  "poker-mistakes-beginners": {
    alt: "Two ways to review a hand: judging the result, or investigating the decision.",
    diagram: "mistakes",
  },
  "gto-poker-strategy": {
    alt: "Concept diagram contrasting one predictable action with a mix of options, without computed frequencies.",
    diagram: "gto",
  },
  "poker-hand-analysis-framework": {
    alt: "A hand analysis framework layers position, board texture, ranges and sizing before the study decision.",
    diagram: "framework",
  },
  "poker-analyzer": {
    alt: "Illustration showing a hand record split into preflop, flop, turn and river for review.",
    diagram: "analyzer",
  },
};

export function ArticleCover({ slug, hero = false }: { slug: string; hero?: boolean }) {
  const cover = covers[slug];
  if (!cover) return null;
  if (cover.file) {
    const raster = cover.file.startsWith("/") ? null : cover.file;
    return (
      // Existing precompressed assets; descriptor sizes keep optimization independent of hosting.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={raster ? `/blog/${raster}-cover-800.webp` : cover.file}
        srcSet={raster ? [480, 800, 1440].map((size) => `/blog/${raster}-cover-${size}.webp ${size}w`).join(", ") : undefined}
        sizes={hero ? "(min-width: 850px) 750px, 94vw" : "(max-width: 639px) 90vw, (max-width: 1152px) 45vw, 535px"}
        width={800}
        height={450}
        alt={cover.alt}
        loading={hero ? "eager" : "lazy"}
        className="block h-full w-full object-cover"
      />
    );
  }
  return (
    <svg role="img" aria-label={cover.alt} viewBox="0 0 640 360" className="block h-full w-full" preserveAspectRatio="xMidYMid slice" fontFamily="system-ui, sans-serif">
      <rect width="640" height="360" fill={cover.diagram === "framework" || cover.diagram === "mistakes" ? "#eae0c8" : "#112c24"} />
      {cover.diagram === "coach" && (
        <>
          <path d="M183 171h46m184 0h44" stroke="#dcc690" strokeWidth="4" strokeDasharray="4 6"/>
          <rect x="77" y="114" width="106" height="113" rx="14" fill="#d7caa8" />
          <path d="M99 142h61m-61 24h61m-61 24h36" stroke="#345044" strokeWidth="5" strokeLinecap="round" />
          <path d="M236 108h149c15 0 28 13 28 28v61c0 15-13 28-28 28h-70l-27 28v-28h-52c-15 0-28-13-28-28v-61c0-15 13-28 28-28Z" fill="#1c4938" stroke="#aec3a8" strokeWidth="2" />
          <text x="310" y="179" fill="#f5f0df" textAnchor="middle" fontSize="24" fontWeight="650">Why?</text>
          <circle cx="504" cy="171" r="62" fill="#e7d8ad" />
          <path d="m475 172 19 19 39-44" fill="none" stroke="#184431" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
          <text x="320" y="303" fill="#e7d8ad" textAnchor="middle" fontSize="18" letterSpacing="3">COACHING CONCEPT</text>
        </>
      )}
      {cover.diagram === "mistakes" && (
        <>
          <path d="M320 58v243" stroke="#9c987e" strokeWidth="2" />
          <path d="m90 118 167 128m0-128L90 246" stroke="#88544c" strokeWidth="5" opacity=".75"/>
          <circle cx="170" cy="181" r="54" fill="#eee6d2" stroke="#88544c" strokeWidth="5" />
          <text x="170" y="202" fill="#85534a" textAnchor="middle" fontSize="56">?</text>
          <path d="M399 221l44-64 48 30 46-63m-62 64 63 47" fill="none" stroke="#25533f" strokeWidth="4"/>
          <circle cx="399" cy="221" r="11" fill="#25533f"/><circle cx="443" cy="157" r="13" fill="#25533f"/><circle cx="537" cy="124" r="11" fill="#25533f"/><circle cx="538" cy="235" r="11" fill="#25533f"/>
          <text x="170" y="291" fill="#4d4335" textAnchor="middle" fontSize="22" fontWeight="650">Result</text>
          <text x="475" y="291" fill="#204734" textAnchor="middle" fontSize="22" fontWeight="650">Decision</text>
        </>
      )}
      {cover.diagram === "gto" && (
        <>
          <path d="M113 147h132m150 0h129" stroke="#a4b8a2" strokeWidth="2" />
          <path d="M179 147v82m281-82v46l-62 43m62-43 62 43" stroke="#e4cd93" strokeWidth="6" fill="none" strokeLinecap="round" />
          <circle cx="179" cy="235" r="19" fill="#e4cd93"/><circle cx="397" cy="242" r="19" fill="#e4cd93"/><circle cx="524" cy="242" r="19" fill="#a2c6b0" />
          <text x="180" y="118" fill="#f3edda" textAnchor="middle" fontSize="22" fontWeight="650">One action</text>
          <text x="460" y="118" fill="#f3edda" textAnchor="middle" fontSize="22" fontWeight="650">Mixed options</text>
          <text x="320" y="314" fill="#aec3a8" textAnchor="middle" fontSize="19">Concept only · not solver output</text>
        </>
      )}
      {cover.diagram === "framework" && (
        <>
          {[["Position", 70, "#b4c3a9"], ["Board texture", 124, "#89aa8f"], ["Ranges", 178, "#507c64"], ["Sizing", 232, "#1b4735"]].map(([label, y, fill], index) => (
            <g key={label} transform={`translate(${100 + index * 38} ${y})`}>
              <path d="M0 0h282l112 32-112 23H0l90-23z" fill={String(fill)} stroke="#eee7d9" strokeWidth="2" />
              <text x="202" y="35" fill={index > 1 ? "#fff9e7" : "#102d21"} textAnchor="middle" fontSize="20" fontWeight="700">{label}</text>
            </g>
          ))}
        </>
      )}
      {cover.diagram === "analyzer" && (
        <>
          <rect x="54" y="55" width="186" height="246" rx="15" fill="#e6dcc3" />
          <text x="80" y="94" fill="#153c2d" fontSize="20" fontWeight="700">Hand record</text>
          <path d="M81 126h125m-125 25h91m-91 25h125m-125 25h67m-67 25h105m-105 25h88" stroke="#738778" strokeWidth="4" strokeLinecap="round" />
          <path d="M238 177h54m0-75v157" stroke="#e1c688" strokeWidth="4" fill="none" />
          {["Preflop", "Flop", "Turn", "River"].map((street, index) => (
            <g key={street} transform={`translate(292 ${102 + index * 52})`}>
              <path d="M0 0h30" stroke="#e1c688" strokeWidth="4" />
              <rect x="30" y="-17" width="257" height="34" rx="9" fill="#255541" stroke="#648771" />
              <text x="48" y="7" fill="#f0ead8" fontSize="19">{street}</text>
            </g>
          ))}
        </>
      )}
    </svg>
  );
}
