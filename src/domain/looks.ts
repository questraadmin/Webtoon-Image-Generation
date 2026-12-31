// The art looks a story can start from, and the grading each one applies.
// A real image service would receive `words`; the simulated artist uses `grade`.

export type Grade = { sat: number; light: number; contrast: number; tint: string; mix: number; line: string; lineWidth: number; soft: number; texture: number };
export type Look = { id: string; name: string; line: string; words: string; grade: Grade };

export const LOOKS: Look[] = [
  { id: "daylight", name: "Soft daylight", line: "Airy colour, thin lines, gentle light", words: "clean thin linework, soft cel shading, airy daylight palette, gentle bounce light",
    grade: { sat: 1, light: .04, contrast: 1, tint: "#fff3df", mix: .06, line: "#4a3440", lineWidth: .85, soft: 0, texture: 0 } },
  { id: "neon", name: "City neon", line: "Deep shadows with electric colour", words: "crisp ink lines, deep violet shadows, electric rim light, saturated night palette",
    grade: { sat: 1.35, light: -.07, contrast: 1.15, tint: "#5a2bd6", mix: .16, line: "#160c26", lineWidth: 1.1, soft: 0, texture: 0 } },
  { id: "storybook", name: "Storybook paint", line: "Painted edges and warm paper", words: "gouache texture, painted edges, warm paper, muted natural colours, almost no outline",
    grade: { sat: .78, light: .03, contrast: .92, tint: "#e9c38f", mix: .17, line: "#7a5540", lineWidth: .55, soft: .6, texture: .22 } },
  { id: "bold", name: "Bold ink", line: "Heavy lines, flat punchy colour", words: "heavy confident ink outlines, flat punchy colour, strong graphic shadows",
    grade: { sat: 1.25, light: 0, contrast: 1.2, tint: "#ffcf3f", mix: .03, line: "#0e0b10", lineWidth: 1.75, soft: 0, texture: 0 } },
  { id: "film", name: "Golden film", line: "Low sun, long shadows, amber air", words: "cinematic low sun, amber haze, long shadows, fine linework, film grain",
    grade: { sat: 1.02, light: -.01, contrast: 1.04, tint: "#ff9a4a", mix: .17, line: "#43231c", lineWidth: .9, soft: 0, texture: .1 } },
  { id: "moonlit", name: "Moonlit quiet", line: "Cool blues, still and a little sad", words: "restrained cool palette, soft gradients, quiet moonlit mood, delicate lines",
    grade: { sat: .72, light: -.05, contrast: .98, tint: "#3f6fb5", mix: .24, line: "#1c2238", lineWidth: .85, soft: .3, texture: 0 } },
];
export const lookById = (id: string) => LOOKS.find(l => l.id === id) ?? LOOKS[0];
/** What the creator settled on. `palette` holds colours read from their moodboard. */
export type LookChoice = { id: string | null; palette: string[]; note: string };
export const noLook: LookChoice = { id: null, palette: [], note: "" };
