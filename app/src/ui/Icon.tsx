/** Line icons from the V1 design handoff. */
const PATHS = {
  odyssey: "M12 2L21 7V17L12 22L3 17V7ZM7 14L12 8L17 14M9 17L12 14L15 17",
  cockpit: "M3 19A10 10 0 1 1 21 19M12 14L17 8M11 14a1 1 0 1 0 2 0a1 1 0 1 0-2 0",
  academy: "M1 9L12 4L23 9L12 14ZM5 11V17Q12 22 19 17V11M22 10V17",
  chronos: "M10 21H3V5H21V10M3 10H14M7 3V7M17 3V7M22 17a5 5 0 1 1-10 0a5 5 0 1 1 10 0M17 14V17L19 18",
  sanctuary: "M9 2H15M21 14a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 14L16 10",
  athlete: "M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12",
  observatory: "M2 14.5L14 7.5L16 11L4.5 17ZM14 7.5L19.5 4L22.5 9L16 11M11.5 13.5V16M11.5 16L8 22M11.5 16L15 22",
  practice: "M2 12H6L10 3L14 21L18 12H22",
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
