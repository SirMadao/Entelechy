/** Small line illustrations in a 32-unit drawing area. Series share a motif and carry their rank. */
const motifs: Record<string, string> = {
  // Training, football and testing use the same etched shield frame as the other awards.
  "athlete:workout:50": "M20 3a3 3 0 1 0 .1 0M5 16l6-6 7 2 5 5h6M17 12l-5 8 8 2 3 8M12 20l-5 7H2",
  "athlete:workout:200": "M16 2L28 7V16Q26 25 16 30Q6 25 4 16V7ZM7 15H25M10 12V18M13 10V20M19 10V20M22 12V18",
  "athlete:match:10": "M11 4L3 8L1 15L7 17L9 13V29H23V13L25 17L31 15L29 8L21 4Q16 12 11 4ZM14 15L16 13V22",
  "athlete:match:50": "M3 7L16 2L29 7V16Q28 25 16 30Q4 25 3 16ZM16 7L19 13L25 14L20 18L21 24L16 21L11 24L12 18L7 14L13 13Z",
  "athlete:match:150": "M8 3H24V10Q24 19 16 21Q8 19 8 10ZM8 6H2Q2 16 10 16M24 6H30Q30 16 22 16M16 21V26M10 29L12 26H20L22 29ZM13 10L16 8L19 10L18 14H14Z",
  "athlete:test:10": "M13 2H19M16 2V6M25 9L28 6M16 6a12 12 0 1 0 .1 0M16 10V12M8 18H10M22 18H24M16 18L21 13",
  "athlete:test:50": "M3 3V28H30M8 24V19M15 24V16M22 24V13M7 14L13 9L18 11L28 3M22 3H28V9",
  "first-whistle": "M12 11H29V17L20 20A9 9 0 1 1 12 11ZM11 17A3 3 0 1 0 11 23A3 3 0 1 0 11 17ZM10 6L8 3M16 6V2M22 6L24 3",
  "ever-present": "M4 6H28V29H4ZM4 12H28M10 3V9M22 3V9M10 20L15 24L23 16",
  benchmark: "M4 29V4M4 5H27L22 11L27 17H4M9 22H14M9 27H19",
  "lab-rat": "M11 3H21M13 3V13L4 26Q3 29 6 29H26Q29 29 28 26L19 13V3M9 21Q13 18 16 21T24 21M16 15H17M13 25H14M20 24H21",
  "first-light": "M2 22H30M6 26H26M8 22a8 8 0 0 1 16 0M16 4V9M4 10L8 14M28 10L24 14",
  "hour-of-power": "M18 2L6 18H15L13 30L26 13H17ZM8 5Q0 11 4 23M24 27Q32 21 28 9",
  "deep-dive": "M3 6Q7 2 11 6T19 6T28 6M16 10V28M8 20L16 28L24 20M5 14L9 18M27 14L23 18",
  "marathon-week": "M3 26L12 10L19 20L23 14L30 26ZM12 10V2L22 5L12 7",
  century: "M5 9L10 20H22L27 9L20 13L16 5L12 13ZM10 24H22M14 28H18",
  thousand: "M16 2L20 11L30 12L22 19L25 29L16 23L7 29L10 19L2 12L12 11ZM16 10L16 19",
  "early-bird": "M2 9Q10 8 16 17Q20 7 30 6L21 16L28 14L16 26L5 17L12 18Z",
  "night-owl": "M4 4L16 10L28 4L26 22L16 29L6 22ZM6 13L14 16L11 20L7 18M26 13L18 16L21 20L25 18M15 21L16 23L17 21",
  "first-paper": "M6 3H20L27 10V29H6ZM20 3V10H27M10 15H21M10 20H17M10 25H14",
  "timed-warrior": "M13 2H19M16 2V6M16 6a12 12 0 1 1-1 0M16 10L20 18L16 23L12 18Z",
  comeback: "M10 8H23L18 3M23 8L18 13M10 8C0 8 0 28 12 28L28 15M21 15H28V22",
  "all-three": "M16 3L23 14H9ZM8 16L15 28H1ZM24 16L31 28H17Z",
  "clean-part": "M26 14V27H4V5H20M9 14L15 20L29 4",
  mapmaker: "M3 7L12 3L20 7L29 3V25L20 29L12 25L3 29ZM12 3V25M20 7V29",
  prepared: "M16 2L28 7Q28 24 16 30Q4 24 4 7ZM10 15L15 20L23 11",
  architect: "M16 3L4 28M16 3L28 28M6 16Q16 25 26 16M16 3V1M16 12V15",
  "perfect-day": "M16 7a9 9 0 1 0 .1 0M16 1V4M16 28V31M1 16H4M28 16H31M12 16L15 19L21 12",
  "perfect-week": "M4 6H28V28H4ZM4 12H28M10 3V9M22 3V9M10 19L15 24L23 15",
  "first-quest": "M7 29V3L26 9L7 16M3 29H15",
  "quest-master": "M5 28L25 8L29 3L23 5L3 25M5 4L27 26M3 3L9 5L27 23M3 20L12 29M20 29L29 20",
  "clean-sweep": "M2 8L7 13L15 4M7 16L12 21L22 10M13 23L18 28L30 15",
  collector: "M3 11L16 4L29 11L16 18ZM3 17L16 24L29 17M3 23L16 30L29 23",
  "opening-move": "M9 26L10 22Q18 19 17 13L9 17L4 12L13 5V2L20 6Q27 9 24 26ZM7 30H26M12 10H13",
  "chess-10h": "M16 1V8M12 4H20M11 24L6 11Q10 6 16 11Q22 6 26 11L21 24ZM10 28H22M9 19H23",
  "first-keys": "M3 5H29V27H3ZM12 17V27M20 17V27M10 5V17H14V5M18 5V17H22V5",
  "piano-10h": "M12 23V8L27 4V20M12 13L27 9M12 23a5 4 0 1 1 0-.1M27 20a5 4 0 1 1 0-.1",
  "first-workout": "M2 16H30M5 10V22M9 6V26M23 6V26M27 10V22",
  "iron-habit": "M10 12C5 -1 27 -1 22 12M6 12H26L30 26L25 29H7L2 26ZM15 16L12 22H19L16 26",
  centurion: "M5 15Q16 -6 27 15M9 15Q16 2 23 15V27L19 29V20H13V29L9 27ZM16 3V8",
  limber: "M16 3a3 3 0 1 1-.1 0M3 8L16 14L29 8M16 14V20L5 29M16 20L27 29",
  "night-ritual": "M16 3A13 13 0 1 0 29 18Q12 22 16 3ZM24 3V12M20 8H28",
  "full-day": "M16 3A13 13 0 1 1 15.9 3M16 3V29M16 10A6 6 0 0 0 16 22M21 10Q17 19 25 19",
  "level:1": "M16 3L20 13L28 16L20 19L16 29L12 19L4 16L12 13Z",
  "level:3": "M16 3A13 13 0 1 1 15.9 3M22 9L19 19L9 23L13 13Z",
  "level:5": "M5 25L10 15L23 3Q30 4 28 11L17 22ZM10 15L17 22M4 28L11 21",
  "level:7": "M2 26L11 11L15 16L21 5L30 26ZM12 26L21 17L18 13",
  "level:10": "M4 28H28M7 24V11M13 24V11M19 24V11M25 24V11M3 9L16 2L29 9Z",
  "level:13": "M2 7Q10 5 16 11Q22 5 30 7V25Q22 23 16 29Q10 23 2 25ZM16 11V29M7 12L12 14M20 14L25 12",
  "level:16": "M2 16Q16 -3 30 16Q16 35 2 16ZM16 10a6 6 0 1 1-.1 0M16 14V18",
  "level:20": "M4 6L11 13L16 3L21 13L28 6L24 22H8ZM9 27H23M16 14V18",
  "level:25": "M16 28Q3 22 3 11Q10 11 16 20Q22 11 29 11Q29 22 16 28ZM11 13L16 3L21 13",
  "level:30": "M16 1L20 12L31 16L20 20L16 31L12 20L1 16L12 12ZM5 5L9 9M23 23L27 27M5 27L9 23M23 9L27 5",
  "focus:25": "M16 5A11 11 0 1 0 16.1 5M16 1V10M1 16H10M22 16H31M16 22V31",
  "focus:100": "M16 3L29 10L16 17L3 10ZM3 16L16 23L29 16M3 22L16 29L29 22",
  "focus:250": "M16 2Q31 18 21 24Q26 12 16 2ZM16 9Q4 21 16 26Q24 24 16 9M6 29H26",
  "focus:500": "M16 4a4 4 0 1 1-.1 0M4 23L12 15H20L28 23M3 26L23 29L29 26L9 24Z",
  "focus:1000": "M16 2L28 9V23L16 30L4 23V9ZM9 16L16 8L23 16L16 24ZM16 14V18",
  "result:flawless": "M3 11L9 4H23L29 11L16 28ZM3 11H29M9 4L16 28L23 4",
  "topic:count:3": "M4 6H28V26H4ZM18 6L11 14L20 17L13 26",
  "topic:count:10": "M4 5L16 2L28 5V17L16 30L4 17ZM10 10H22V16L16 22L10 16Z",
};

function symbol(id: string) {
  const [family, subject, tier] = id.split(":");
  if ((family === "result" && tier) || family === "full-set" || family === "topic-hunter") {
    const path = subject === "ocr-h446" ? "M6 7H26V25H6ZM12 12H20V20H12ZM12 3V7M20 3V7M12 25V29M20 25V29M2 12H6M2 20H6M26 12H30M26 20H30"
      : subject === "aqa-7357" ? "M3 9H29M8 9V25L5 28M22 9V24Q22 29 27 25"
      : "M25 6V3H7L18 16L7 29H25V25";
    return { path, rank: tier || (family === "full-set" ? "SET" : "HUNT") };
  }
  if (id.startsWith("paper-mill-")) return { path: "M3 10V29H20M8 6V25H24M12 2H29V21H12ZM16 8H25M16 14H22", rank: id.slice(11) };
  if (id.startsWith("level-")) return { path: "M4 27L16 17L28 27M4 16L16 6L28 16", rank: id.slice(6) };
  if (family === "topic" && subject !== "count") return { path: motifs["first-quest"], rank: tier };
  if (family === "athlete" && motifs[id]) return { path: motifs[id], rank: tier };
  if (family === "athlete") return { path: "M16 3A13 13 0 1 0 16 29A13 13 0 1 0 16 3ZM16 9L22 13L20 20H12L10 13Z", rank: tier };
  return { path: motifs[id] ?? motifs["first-quest"] };
}

export function Insignia({ id }: { id: string }) {
  const { path, rank } = symbol(id);
  return <svg className="insignia" viewBox="-18 -18 68 68" aria-hidden="true" fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round">
    <path d="M16 -15L43 0V32L16 47L-11 32V0Z" fill="var(--strip)" strokeOpacity=".65" />
    <path d="M-7 11V3L0 -1M32 -1L39 3V11M-7 21V29L0 33M32 33L39 29V21" strokeWidth="2" />
    <path d={path} strokeWidth="2.2" transform={rank ? "translate(2 -3) scale(.875)" : undefined} />
    {rank && <text x="16" y="36" fill="currentColor" stroke="none" textAnchor="middle" fontSize="9" fontWeight="bold">{rank.toUpperCase()}</text>}
  </svg>;
}
