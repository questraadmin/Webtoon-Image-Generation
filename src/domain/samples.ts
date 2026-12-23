import type { CardKind } from "./types.ts";

/**
 * Example stories to open, play with and change. Original starter material, written by hand,
 * meant for the founder to rewrite. Covers are placeholders until real art is made for them.
 */
export type SampleCard = { key: string; kind: CardKind; title: string; body: string; x: number; y: number; color?: string; canon?: boolean };
export type Sample = {
  id: string; title: string; genre: string; line: string;
  /** Two colours for the placeholder cover. */
  art: readonly [string, string];
  cards: SampleCard[];
  links: readonly (readonly [from: string, to: string, label: string])[];
  zones: { label: string; x: number; y: number; w: number; h: number }[];
};

export const SAMPLES: Sample[] = [
  { id: "night-post", title: "The Night Post", genre: "Mystery", line: "A courier delivers letters that were written tomorrow.", art: ["#ff3d8b", "#5b2bd6"],
    cards: [
      { key: "premise", kind: "premise", title: "Premise", body: "In a harbour town where the fog never lifts, a night courier finds her bag filling with letters dated one day ahead.", x: -160, y: -330, canon: true },
      { key: "rin", kind: "character", title: "Rin", body: "Night courier, seventeen. Knows every stair in town and nobody on them. Reads other people’s mail only when it rains.", x: -520, y: -120, color: "rose", canon: true },
      { key: "oda", kind: "character", title: "Oda", body: "Keeps the gatehouse ledger and has never once lied in it. That is about to become a problem.", x: -520, y: 110, color: "sky" },
      { key: "harbour", kind: "world", title: "Fog Harbour", body: "The fog comes in at six and leaves at six. Lamps are lit by whoever lives nearest. Nobody asks why the ferry never arrives.", x: 210, y: -130, color: "moss" },
      { key: "rule", kind: "world", title: "The rule of the letters", body: "A letter from tomorrow can be delivered, burned or kept. Whatever Rin chooses, the letter still turns out to be true.", x: 210, y: 90 },
      { key: "gate", kind: "scene", title: "Rin stops at the gate", body: "Rin stops at the gate.\n“It was locked last night.”\nA light comes on upstairs.\nIn her bag, one envelope is warm.", x: -160, y: -70 },
      { key: "ledger", kind: "scene", title: "The ledger is wrong", body: "Oda runs a finger down the page.\n“You came through at midnight. It says so.”\nRin has not been here before.", x: -160, y: 170 },
      { key: "look", kind: "style", title: "Look and feel", body: "Thick ink, soft grey wash, one warm lamp colour per page. Wide quiet panels, then a tight one when a letter opens.", x: 210, y: 300 },
      { key: "n1", kind: "note", title: "who writes the letters", body: "Who writes the letters? Maybe Rin does, later.", x: 540, y: -260, color: "sand" },
      { key: "n2", kind: "note", title: "ferry idea", body: "The ferry arrives in the last chapter. Somebody is on it.", x: 560, y: 40, color: "plum" },
    ],
    links: [["rin", "gate", "is stopped here"], ["oda", "ledger", "keeps it"], ["rin", "oda", "do not trust each other yet"], ["harbour", "gate", "the old gatehouse"], ["rule", "gate", "first warm letter"]],
    zones: [{ label: "Chapter 1", x: -200, y: -120, w: 350, h: 500 }] },
  { id: "second-bell", title: "Second Bell", genre: "School romance", line: "Two rivals share one desk, twelve hours apart.", art: ["#ff7a59", "#ff3d8b"],
    cards: [
      { key: "premise", kind: "premise", title: "Premise", body: "A day student and a night student share the same desk and have never met. They start leaving notes in it.", x: -160, y: -320, canon: true },
      { key: "mio", kind: "character", title: "Mio", body: "Day class. Top of every list and tired of it. Draws in the margins and hides the pages.", x: -520, y: -110, color: "rose", canon: true },
      { key: "kai", kind: "character", title: "Kai", body: "Night class. Works at a bakery from four. Fixes things other people throw away, including desks.", x: 210, y: -110, color: "sky", canon: true },
      { key: "desk", kind: "world", title: "Desk 14", body: "Third row by the window. A loose panel underneath, just big enough for a folded page.", x: -160, y: -90, color: "sand" },
      { key: "first", kind: "scene", title: "The first note", body: "Mio finds her drawing finished by someone else.\nUnderneath, in pencil: “You stopped at the best part.”\nShe looks around. The room is empty.", x: -160, y: 110 },
      { key: "bell", kind: "scene", title: "Second bell", body: "The bell rings twice on Fridays.\nMio is late leaving. Kai is early.\nThe door opens while she is still writing.", x: -160, y: 340 },
      { key: "look", kind: "style", title: "Look and feel", body: "Clean line, lots of white, pink only where a note appears. Mio’s panels in daylight, Kai’s under one lamp.", x: 210, y: 150 },
      { key: "n1", kind: "note", title: "rule", body: "They never use names in the notes. First name = big moment.", x: -500, y: 160, color: "plum" },
    ],
    links: [["mio", "desk", "by day"], ["kai", "desk", "by night"], ["desk", "first", "where it starts"], ["first", "bell", "leads to"]],
    zones: [] },
  { id: "salt-crown", title: "Salt Crown", genre: "Fantasy adventure", line: "The heir to a drowned kingdom works as a tide-reader on a merchant ship.", art: ["#2bb8d6", "#5b2bd6"],
    cards: [
      { key: "premise", kind: "premise", title: "Premise", body: "A kingdom sank in one night. Its last heir reads tides for a merchant captain who is hunting the crown that drowned it.", x: -160, y: -320, canon: true },
      { key: "ves", kind: "character", title: "Ves", body: "Tide-reader. Can tell the hour by tasting the water. Has not said her real name in nine years.", x: -520, y: -110, color: "sky", canon: true },
      { key: "bram", kind: "character", title: "Captain Bram", body: "Cheerful, generous, and in terrible debt. Believes the crown will fix everything.", x: -520, y: 120, color: "sand" },
      { key: "sea", kind: "world", title: "The Low Sea", body: "Shallow enough to see rooftops on a clear day. Sailors drop a coin over the palace out of habit.", x: 210, y: -110, color: "moss" },
      { key: "crown", kind: "world", title: "The Salt Crown", body: "Whoever wears it commands the tide. Nobody mentions what the tide takes in return.", x: 210, y: 110, canon: true },
      { key: "roof", kind: "scene", title: "Rooftops under the keel", body: "The ship drifts over the drowned city.\nVes will not look down.\n“You have sailed here before,” says Bram.\n“Everyone has.”", x: -160, y: -80 },
      { key: "arc", kind: "arc", title: "Book one", body: "Ves hides who she is, helps find the crown, and has to decide whether to let Bram wear it.", x: -160, y: 180 },
      { key: "n1", kind: "note", title: "ending", body: "What if the sea is the one keeping the kingdom safe?", x: 540, y: -260, color: "rose" },
    ],
    links: [["ves", "roof", "her home, below"], ["bram", "crown", "wants"], ["ves", "bram", "works for"], ["sea", "roof", "over the palace"], ["crown", "arc", "the choice"]],
    zones: [{ label: "The world", x: 180, y: -160, w: 330, h: 470 }] },
];

/** Short prompts to click instead of facing an empty box. */
export const IDEAS = [
  "A lighthouse keeper discovers the light has been signalling someone",
  "Two delivery riders race the same route every night and have never spoken",
  "A girl inherits a bathhouse that only spirits can find",
  "The class clown is the only one who remembers yesterday",
  "A retired monster hunter opens a noodle stall",
  "Twins swap schools for one week and one of them refuses to swap back",
  "A boy can hear what paintings say after closing time",
  "The last train of the night has one stop that is not on any map",
];
