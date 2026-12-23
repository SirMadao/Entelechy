/** Line icons from the V1 design handoff. */
const PATHS = {
  device: "M3 4H21V17H3ZM8 21H16M12 17V21M7 8H17M7 12H13",
  odyssey: "M12 2L21 7V17L12 22L3 17V7ZM7 14L12 8L17 14M9 17L12 14L15 17",
  cockpit: "M3 19A10 10 0 1 1 21 19M12 14L17 8M11 14a1 1 0 1 0 2 0a1 1 0 1 0-2 0",
  academy: "M1 9L12 4L23 9L12 14ZM5 11V17Q12 22 19 17V11M22 10V17",
  chronos: "M10 21H3V5H21V10M3 10H14M7 3V7M17 3V7M22 17a5 5 0 1 1-10 0a5 5 0 1 1 10 0M17 14V17L19 18",
  sanctuary: "M9 2H15M21 14a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 14L16 10",
  skills: "M12 2L21 7V17L12 22L3 17V7ZM12 18V8M7.5 12L12 7.5L16.5 12M8.5 16.5L12 13L15.5 16.5",
  athlete: "M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12",
  athena: "M12 6Q7 2 2 5V19Q7 16 12 20Q17 16 22 19V5Q17 2 12 6ZM12 6V20",
  note: "M5 2H15L20 7V22H5ZM15 2V7H20M9 12H16M9 16H16",
  character: "M8 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21Q4 14 12 14Q20 14 20 21",
  quote: "M10 6Q5 7 5 13V17H10V12H6M20 6Q15 7 15 13V17H20V12H16",
  link: "M10 14L14 10M11 6L13 4A5 5 0 0 1 20 11L18 13M13 18L11 20A5 5 0 0 1 4 13L6 11",
  play: "M6 4V20L20 12Z",
  expand: "M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15",
  back: "M14 5L7 12L14 19",
  observatory: "M2 14.5L14 7.5L16 11L4.5 17ZM14 7.5L19.5 4L22.5 9L16 11M11.5 13.5V16M11.5 16L8 22M11.5 16L15 22",
  practice: "M2 12H6L10 3L14 21L18 12H22",
  sleep: "M20 14.5A8.5 8.5 0 1 1 9.5 4A7 7 0 0 0 20 14.5ZM15 4H20L15 9H20",
  menu: "M3 5H21M3 12H21M3 19H21",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
