import { colorOf } from "../../domain/cast.ts";
import { cel, glow, mix, type Paint } from "./colour.ts";

// An original paper-doll style anime figure, built from the character sheet's own
// choices. The chin sits near y=48, the neck near 60, the feet near 470.

export type Pose = "stand" | "run" | "reach" | "sit" | "point" | "guard" | "leap" | "crouch" | "hold";
export type Mood = "calm" | "happy" | "guilty" | "angry" | "scared" | "sad" | "surprised" | "determined";
export type Facing = "front" | "side" | "back";
export type Values = Record<string, string>;
type P = [number, number];

/** Shoulder, elbow, hand and hip, knee, foot for each side, plus a body lean in degrees. */
const POSES: Record<Pose, { la: [P, P]; ra: [P, P]; ll: [P, P]; rl: [P, P]; lean: number }> = {
  stand: { la: [[-52, 140], [-50, 205]], ra: [[52, 140], [48, 205]], ll: [[-20, 330], [-22, 452]], rl: [[20, 330], [24, 452]], lean: 0 },
  hold: { la: [[-54, 135], [-12, 165]], ra: [[54, 135], [14, 165]], ll: [[-20, 330], [-24, 452]], rl: [[20, 330], [22, 452]], lean: 0 },
  point: { la: [[-52, 140], [-44, 205]], ra: [[82, 92], [140, 70]], ll: [[-26, 330], [-36, 452]], rl: [[26, 328], [38, 452]], lean: 3 },
  reach: { la: [[-70, 120], [-96, 170]], ra: [[70, 48], [98, -16]], ll: [[-34, 322], [-60, 440]], rl: [[30, 330], [36, 452]], lean: 8 },
  run: { la: [[-78, 128], [-52, 84]], ra: [[60, 138], [98, 162]], ll: [[-52, 306], [-126, 352]], rl: [[52, 292], [40, 408]], lean: 14 },
  leap: { la: [[-86, 88], [-128, 50]], ra: [[84, 104], [132, 72]], ll: [[-58, 282], [-118, 336]], rl: [[62, 268], [84, 352]], lean: 10 },
  guard: { la: [[-62, 128], [4, 112]], ra: [[72, 126], [42, 74]], ll: [[-46, 320], [-72, 446]], rl: [[44, 316], [70, 446]], lean: -4 },
  crouch: { la: [[-62, 150], [-54, 236]], ra: [[58, 146], [18, 200]], ll: [[-70, 262], [-38, 356]], rl: [[62, 268], [52, 362]], lean: 8 },
  sit: { la: [[-52, 145], [-30, 212]], ra: [[52, 145], [30, 212]], ll: [[-34, 250], [-34, 372]], rl: [[36, 252], [38, 372]], lean: 0 },
};
export type FigureInput = { v: Values; pose: Pose; mood: Mood; facing: Facing; turn?: number; drift?: boolean };

export function figure(p: Paint, f: FigureInput): string {
  const { v, facing } = f, { g } = p, back = facing === "back", side = facing === "side", old = v.age === "older", child = v.age === "child", teen = v.age === "teen";
  const w = p.w * 2.6, ink = (d: string, fill: string, k = 1, extra = "") => `<path d="${d}" fill="${fill}" stroke="${p.line}" stroke-width="${w * k}" stroke-linejoin="round" stroke-linecap="round"${extra}/>`;
  const hairBase = f.drift ? mix(colorOf("hairColor", v.hairColor, "#6b452f"), "#3f9ad0", .8) : old ? mix(colorOf("hairColor", v.hairColor, "#6b452f"), "#d8d8e0", .72) : colorOf("hairColor", v.hairColor, "#6b452f");
  const skin = colorOf("skin", v.skin, "#f9cfb2"), cloth = colorOf("cloth", v.cloth, "#2f4172"), accent = colorOf("cloth", v.accent, "#e0a432"), pose = POSES[side && f.pose === "stand" ? "stand" : f.pose];
  const broad = (v.build === "broad" ? 9 : v.build === "average" ? 4 : 0) + (v.shape === "man" ? 5 : 0) - (child ? 7 : 0), sh = side ? 20 + broad / 2 : 33 + broad, extras = (v.extras ?? "").split(",");
  const limb = (a: P, b: P, c: P, size: number, color: string, shade = true) => { const base = g(color), taper = size * .8, joint = (n: number) => [[`M${a}L${b}`, size + n], [`M${b}L${c}`, taper + n]] as const, dark = mix(base, g("#3a2350"), .3);
    const draw = (n: number, color: string, k = 1, move = "") => joint(n).map(([d, t]) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${t * k}" stroke-linecap="round"${move}/>`).join("");
    return draw(w * 2, p.line) + draw(0, base) + (shade ? draw(0, dark, .32, ` transform="translate(${size * .28} ${size * .1})"`) : ""); };
  const outfit = v.outfit ?? "coat", bare = outfit === "dress" || outfit === "apron", skirt = outfit === "uniform" && v.shape !== "man", legColor = outfit === "dress" || skirt ? skin : outfit === "uniform" ? mix(cloth, "#1c1c30", .35) : outfit === "armour" ? "#8d93a6" : mix(cloth, "#17141f", .62), shoe = mix(accent, "#241a26", .6);
  const s = (n: number) => side ? n * .42 : n;

  // ---- Legs
  const leg = ([k, t]: [P, P], hip: number) => { const size = 25 + broad * .35, foot: P = [t[0], t[1]], dir = side ? 12 : Math.sign(hip) * 7;
    return limb([s(hip), 205], [s(k[0]), k[1]], [s(t[0]), t[1]], size, legColor) + (outfit === "armour" || outfit === "coat" || outfit === "robe" || skirt ? limb([s((k[0] + t[0]) / 2), (k[1] + t[1]) / 2 + 6], [s((k[0] + 2 * t[0]) / 3), (k[1] + 2 * t[1]) / 3 + 4], [s(t[0]), t[1]], size + (skirt ? 1 : 5), skirt ? "#38324a" : shoe) : "")
      + ink(`M${s(foot[0]) - 14},${foot[1] + 16}q-3,-24 13,-25q15,0 ${17 + dir},25z`, g(shoe)); };
  const legs = leg(pose.ll, -14) + leg(pose.rl, 14);
  // ---- Arms
  const sleeve = bare && outfit === "dress" ? skin : outfit === "armour" ? "#a9afc2" : outfit === "apron" ? "#f6f3f0" : cloth, glove = extras.includes("gloves") ? accent : skin;
  const arm = ([e, h]: [P, P], x: number) => limb([x, 84], [s(e[0]) + (side ? 4 : 0), e[1]], [s(h[0]), h[1]], 23 + broad * .3, sleeve) + `<circle cx="${s(h[0])}" cy="${h[1] + 4}" r="9.5" fill="${g(glove)}" stroke="${p.line}" stroke-width="${w}"/>`;
  const armL = arm(pose.la, -sh + 7), armR = arm(pose.ra, sh - 7);
  // ---- Body and clothes
  const hem = { coat: 318, hoodie: 214, uniform: 208, dress: 302, apron: 224, robe: 372, armour: 218, suit: 232 }[outfit] ?? 220, flare = { coat: 26, dress: 34, robe: 28 }[outfit] ?? 2, wx = side ? 17 : 25 + broad * .5, blow = f.pose === "run" || f.pose === "leap" ? -34 : f.pose === "stand" ? 0 : -10;
  const torso = `M${-sh},86Q${-sh + 6},70 -12,66L12,66Q${sh - 6},70 ${sh},86L${wx},158L${wx + 6 + flare * .3},206${hem > 230 ? `Q${wx + flare + blow * .3},260 ${wx + flare + blow},${hem}Q${blow},${hem + 12} ${-wx - flare + blow},${hem}Q${-wx - flare + blow * .3},260 ${-wx - 6 - flare * .3},206` : `L${wx + 5},${hem}Q0,${hem + 7} ${-wx - 5},${hem}`}L${-wx},158Z`;
  const main = cel(p, outfit === "armour" ? "#b8bed0" : outfit === "apron" ? "#f6f3f0" : cloth, 8, side ? .5 : .66);
  let body = skirt ? ink(`M${-wx - 2},196L${-wx - 22 + blow * .5},272L${-wx + 2 + blow * .5},264L${-6 + blow * .5},276L${wx - 8 + blow * .5},264L${wx + 20 + blow * .5},272L${wx + 2},196Z`, cel(p, mix(cloth, accent, .25), 8, .6)) : "";
  if (extras.includes("cape")) body += ink(`M${-sh + 2},76Q${-sh - 34 + blow},220 ${-sh - 22 + blow * 1.6},372Q${blow},392 ${sh + 16 + blow},366Q${sh + 24},220 ${sh - 2},76Z`, cel(p, accent, 0, .5));
  body += ink(torso, main);
  const trim = g(accent), dark = mix(g(cloth), g("#241a33"), .45);
  if (!back) {
    if (outfit === "coat") body += ink(`M-14,66L-5,128L-24,96ZM14,66L5,128L24,96Z`, g(mix(cloth, "#ffffff", .14)), .8) + `<path d="M0,126L${blow * .4},${hem + 4}" stroke="${p.line}" stroke-width="${w}" fill="none"/>` + [146, 172, 198].map(y => `<circle cx="9" cy="${y}" r="3.6" fill="${trim}"/>`).join("") + `<path d="M${-wx - 3},178L${wx + 3},178" stroke="${trim}" stroke-width="8"/>`;
    if (outfit === "hoodie") body += ink(`M-24,68Q0,100 24,68Q20,112 0,112Q-20,112 -24,68Z`, dark, .8) + `<path d="M-7,104v30M7,104v30" stroke="${trim}" stroke-width="4" stroke-linecap="round"/>` + ink("M-19,166h38l7,30h-52z", dark, .7);
    if (outfit === "uniform") body += ink("M-24,68L0,116L24,68L14,64L0,84L-14,64Z", g("#f8f5f2"), .8) + ink("M-9,108L9,108L5,120L11,146L0,154L-11,146L-5,120Z", trim, .7);
    if (outfit === "suit") body += ink("M-15,66L0,150L15,66Z", g("#f8f5f2"), .8) + ink("M-5,76L5,76L7,130L0,142L-7,130Z", trim, .7) + ink("M-15,66L-2,150L-26,104ZM15,66L2,150L26,104Z", dark, .7);
    if (outfit === "dress") body += ink("M-15,66Q0,94 15,66L10,62H-10Z", g("#fff8f2"), .7) + `<path d="M${-wx},160Q0,172 ${wx},160" stroke="${trim}" stroke-width="10" fill="none"/>` + ink("M-14,160q-16,-14 -18,2q0,14 18,4q18,10 18,-4q-2,-16 -18,-2z", trim, .6);
    if (outfit === "apron") body += ink(`M-17,88H17L21,150L34,158L38,300Q0,312 -38,300L-34,158L-21,150Z`, cel(p, cloth, 8), 1) + `<path d="M-17,90L-15,66M17,90L15,66" stroke="${g(cloth)}" stroke-width="6"/>` + `<path d="M-18,206h36v30q-18,10 -36,0z" fill="none" stroke="${trim}" stroke-width="4"/>`;
    if (outfit === "robe") body += ink(`M-20,66L14,170L-6,178L-30,84ZM20,66L-2,130L8,152L30,84Z`, trim, .8) + ink(`M${-wx - 3},166h${wx * 2 + 6}v24h${-wx * 2 - 6}z`, trim, .8);
    if (outfit === "armour") body += ink(`M${-sh + 6},88Q0,70 ${sh - 6},88L22,142Q0,158 -22,142Z`, cel(p, "#dfe4f0", 20), 1) + `<path d="M0,86V148" stroke="${p.line}" stroke-width="${w * .8}"/>` + ink(`M${-wx - 5},176h${wx * 2 + 10}v14h${-wx * 2 - 10}z`, trim, .8);
  } else body += `<path d="M0,72V${Math.min(hem, 300)}" stroke="${dark}" stroke-width="${w}" fill="none"/>` + (outfit === "robe" || outfit === "dress" ? ink("M-26,158h52v30h-52z", trim, .8) : "") + (outfit === "hoodie" ? ink("M-28,70Q0,130 28,70Q0,56 -28,70Z", dark, .8) : "");
  if (outfit === "armour") body += ink(`M${-sh - 7},98Q${-sh - 6},70 ${-sh + 16},74L${-sh + 14},106ZM${sh + 7},98Q${sh + 6},70 ${sh - 16},74L${sh - 14},106Z`, cel(p, "#cfd5e4", 20), 1);
  if (extras.includes("satchel")) body += `<path d="M${-sh + 8},80L${wx + 4},190" stroke="${g("#7a4b2c")}" stroke-width="8"/>` + ink(`M${wx - 6},182h34v38h-34z`, g("#99623a"));
  const neck = ink("M-8.5,40L-10,72Q0,80 10,72L8.5,40Z", cel(p, mix(skin, "#8a3b4a", .16), 90, .4));
  if (extras.includes("scarf")) body += "";
  const scarf = extras.includes("scarf") ? ink("M-26,56Q0,78 26,56Q34,74 24,84Q0,98 -24,84Q-34,74 -26,56Z", cel(p, accent, 90, .55)) + ink(`M14,80Q${26 + blow * -.6},120 ${20 - blow * 1.4},${158 - Math.abs(blow)}L${40 - blow * 1.4},${152 - Math.abs(blow)}Q44,110 28,76Z`, cel(p, accent, 90, .6)) : "";
  const held = v.holds && v.holds !== "nothing" && (f.pose === "hold" || f.pose === "guard" || f.pose === "stand") ? `<g transform="translate(${s(pose.ra[1][0])} ${pose.ra[1][1]}) scale(.5) ${v.holds === "sword" ? "rotate(18)" : ""}">${prop(p, v.holds, accent, "soft")}</g>` : "";

  const head = drawHead(p, f, hairBase, skin, accent, w, ink), size = child ? 1.42 : teen ? 1.3 : 1.2, tilt = f.mood === "sad" || f.mood === "guilty" ? 6 : f.pose === "run" ? -8 : 0;
  const H = (x: string) => `<g transform="translate(0 ${child ? 6 : 0}) rotate(${tilt} 0 50) scale(${size}) translate(0 ${-50 + 50 / size})">${x}</g>`;
  const upper = back ? armL + armR + body + neck + scarf + H(head.front + head.back) : (f.pose === "guard" || f.pose === "hold" ? H(head.back) + body + neck + armL + armR + held + scarf + H(head.front) : H(head.back) + armL + (side ? "" : armR) + body + neck + (side ? armR : "") + held + scarf + H(head.front));
  const squash = child ? "translate(0 62) scale(.86 .74) translate(0 -50)" : "", all = `<g transform="rotate(${pose.lean} 0 220)">${upper}</g>`;
  return `<g transform="${squash}">${legs}${all}</g>`;
}

function drawHead(p: Paint, f: FigureInput, hairColor: string, skinColor: string, accent: string, w: number, ink: (d: string, fill: string, k?: number, extra?: string) => string) {
  const { v, mood, facing } = f, { g } = p, style = v.hair ?? "short", fringe = v.fringe ?? "side", turn = facing === "side" ? 15 : (f.turn ?? 0) * 9, hair = cel(p, hairColor, 25, .68, .34), hairDark = cel(p, mix(hairColor, "#2a1a3c", .3), 0, .9), shine = mix(g(hairColor), "#ffffff", .5), skin = cel(p, skinColor, 12, .74, .2), ex = (v.extras ?? "").split(",");
  let back = "", front = "";
  const cap = "M-46,8C-56,-76 56,-76 46,8";
  if (style === "long") back = ink("M-44,-20C-60,40 -62,110 -52,176Q-40,164 -34,182Q-20,166 -8,184Q4,168 18,184Q30,166 40,180Q46,162 54,174C62,110 60,40 44,-20C30,-64 -30,-64 -44,-20Z", hairDark);
  if (style === "bob") back = ink("M-46,-16C-62,20 -60,48 -52,66L-40,58L-34,70L-14,60L12,62L32,70L40,58L54,64C60,44 62,18 46,-16C30,-64 -30,-64 -46,-16Z", hairDark);
  if (style === "ponytail") back = ink("M22,-52C74,-70 92,-10 70,60Q62,96 74,118Q46,104 48,62Q48,8 20,-28Z", hairDark) + ink(cap + "Q0,40 -45,8Z", hairDark);
  if (style === "bun") back = ink("M-18,-70a22,20 0 1 1 36,0a22,20 0 1 1 -36,0z", hair) + ink(cap + "Q0,40 -45,8Z", hairDark);
  if (style === "curly") back = [...Array(13)].map((_, i) => { const a = Math.PI * (.9 + i * 1.2 / 12), r = 46; return `<circle cx="${Math.cos(a) * r}" cy="${Math.sin(a) * r - 6}" r="19" fill="${hairDark}" stroke="${p.line}" stroke-width="${w}"/>`; }).join("") + [-46, 46].map(x => `<circle cx="${x}" cy="26" r="17" fill="${hairDark}" stroke="${p.line}" stroke-width="${w}"/>`).join("");
  if (style === "spiky") back = ink("M-44,14L-66,-4L-52,-18L-72,-42L-46,-44L-46,-74L-20,-62L-4,-88L14,-64L42,-78L44,-48L70,-44L54,-20L68,-2L44,14Z", hairDark);
  if (style === "short" || style === "buzz") back = ink(cap + "Q40,30 34,34L-34,34Q-40,30 -45,8Z", hairDark);

  if (facing === "back") {
    // From behind there is only hair, with a few strands to give it direction.
    const shell = style === "long" ? "M-46,-6C-52,-66 52,-66 46,-6C58,50 58,120 50,170Q0,190 -50,170C-58,120 -58,50 -46,-6Z" : style === "bob" ? "M-46,-6C-52,-66 52,-66 46,-6C60,30 58,52 50,66Q0,78 -50,66C-58,52 -60,30 -46,-6Z" : "M-44,6C-52,-66 52,-66 44,6Q38,44 16,50L0,44L-16,50Q-38,44 -44,6Z";
    front = ink("M-34,20Q0,64 34,20Z", skin) + (style === "curly" || style === "spiky" ? back : "") + ink(shell, hair) + `<path d="M-20,-40Q-30,0 -22,40M0,-46V44M20,-40Q30,0 22,40" fill="none" stroke="${p.line}" stroke-opacity=".45" stroke-width="${w * .7}"/>` + `<path d="M-30,-26Q0,-40 30,-26" stroke="${shine}" stroke-opacity=".6" stroke-width="6" fill="none" stroke-linecap="round"/>`;
    if (style === "bun" || style === "ponytail") front += back;
    return { front: front + hats(p, ex, accent, ink), back: "" };
  }
  // ---- Face
  const child = v.age === "child", older = v.age === "older", man = v.shape === "man", jaw = child ? 44 : man ? 51 : 48, chin = man ? 9 : 5, cheek = man ? 31 : 28;
  front += ink(`M-39,6q-10,-6 -9,8q2,14 13,13z`, skin, .9) + (facing === "side" ? "" : ink(`M39,6q10,-6 9,8q-2,14 -13,13z`, skin, .9));
  front += ink(facing === "side" ? `M-38,-12C-38,-54 36,-54 38,-14Q39,2 47,15Q47,19 40,20L41,26L38,29L39,35Q36,${jaw - 2} 22,${jaw}Q-12,46 -30,18Z` : `M-39,-12C-40,-54 40,-54 39,-12C39,10 ${cheek},${jaw - 14} ${chin},${jaw}Q0,${jaw + 3} ${-chin},${jaw}C${-cheek},${jaw - 14} -39,10 -39,-12Z`, skin);
  const eyeY = child ? 8 : 5, eh = (child ? 13.5 : older ? 8 : man ? 9 : 12) * (mood === "surprised" || mood === "scared" ? 1.18 : mood === "angry" || mood === "determined" ? .84 : 1), ew = child ? 10.5 : man ? 9 : 10.5, iris = g(colorOf("eyes", v.eyes, "#8a4b2a")), dark = mix(iris, g("#1a1026"), .6), lash = mix(p.line, "#120a18", .5);
  const eye = (x: number, squeeze: number) => {
    const W = ew * squeeze; if (mood === "happy") return `<path d="M${x - W},${eyeY + 3}Q${x},${eyeY - 11} ${x + W},${eyeY + 3}" fill="none" stroke="${lash}" stroke-width="${w * 1.6}" stroke-linecap="round"/>`;
    const id = p.id(), pupil = mood === "scared" || mood === "surprised" ? .66 : 1; p.defs.push(`<clipPath id="${id}"><ellipse cx="${x}" cy="${eyeY}" rx="${W}" ry="${eh}"/></clipPath><linearGradient id="${id}i" x1="0" y1="0" x2="0" y2="1"><stop offset=".1" stop-color="${dark}"/><stop offset=".62" stop-color="${iris}"/><stop offset="1" stop-color="${mix(iris, "#ffffff", .5)}"/></linearGradient>`);
    return `<ellipse cx="${x}" cy="${eyeY}" rx="${W}" ry="${eh}" fill="#fffdfb"/><g clip-path="url(#${id})"><ellipse cx="${x + turn * .1}" cy="${eyeY + (mood === "sad" || mood === "guilty" ? 3 : 1)}" rx="${W * .74 * pupil}" ry="${eh * .92 * pupil}" fill="url(#${id}i)"/><ellipse cx="${x + turn * .1}" cy="${eyeY + 1}" rx="${W * .3 * pupil}" ry="${eh * .42 * pupil}" fill="${dark}"/><path d="M${x - W},${eyeY - eh}h${W * 2}v${eh * .5}h${-W * 2}z" fill="${dark}" opacity=".35"/><circle cx="${x - W * .28}" cy="${eyeY - eh * .36}" r="${W * .27}" fill="#fff"/><circle cx="${x + W * .3}" cy="${eyeY + eh * .42}" r="${W * .14}" fill="#fff" opacity=".9"/></g>`
      + `<path d="M${x - W - 1.5},${eyeY - eh * .28}Q${x - W * .4},${eyeY - eh * 1.24} ${x + W * .7},${eyeY - eh * .86}Q${x + W + 1},${eyeY - eh * .6} ${x + W + 2.5},${eyeY - eh * .1}" fill="none" stroke="${lash}" stroke-width="${w * (man ? 1.2 : 1.55)}" stroke-linecap="round" stroke-linejoin="round"/><path d="M${x - W * .5},${eyeY + eh + 1}Q${x},${eyeY + eh + 2.5} ${x + W * .5},${eyeY + eh + .5}" fill="none" stroke="${lash}" stroke-width="${w * .5}" stroke-linecap="round" opacity=".7"/>`; };
  const L = -17.5 + turn, R = 17.5 + turn, one = facing === "side";
  front += (one ? "" : eye(L, turn < 0 ? .84 : 1)) + (one ? eye(24, .72) : eye(R, turn > 0 ? .84 : 1));
  const by = eyeY - eh - 6, tiltIn = { angry: 6, determined: 4, sad: -5, guilty: -4, scared: -6, surprised: -2, happy: -1, calm: 0 }[mood], lift = mood === "surprised" || mood === "scared" ? -5 : mood === "angry" ? 3 : 0, brow = mix(g(hairColor), p.line, .55);
  const eb = (x: number, d: number) => `<path d="M${x - 9 * d},${by + lift - tiltIn * .5}Q${x},${by + lift - 3} ${x + 9 * d},${by + lift + tiltIn * .8}" fill="none" stroke="${brow}" stroke-width="${w * (man ? 1.7 : 1.15)}" stroke-linecap="round"/>`;
  front += (one ? "" : eb(L, 1)) + (one ? eb(24, -1) : eb(R, -1));
  const nx = turn * 1.35, my = child ? 32 : 34, blush = p.g("#ff7f8e"), lip = mix(p.line, "#a0303c", .45);
  if (!one) front += `<path d="M${nx + 1.5},21q3.5,3 -1.5,4" fill="none" stroke="${mix(p.g(skinColor), p.line, .55)}" stroke-width="${w * .7}" stroke-linecap="round"/>`;
  const mx = one ? 27 : nx, mouth: Record<Mood, string> = { calm: `M${mx - 6},${my}q6,2.4 12,0`, happy: `M${mx - 10},${my - 3}q10,3 20,0q-3,15 -10,15q-7,0 -10,-15z`, guilty: `M${mx - 6},${my + 2}q3,-3 6,-1q3,2 6,0`, angry: `M${mx - 9},${my + 4}q9,-9 18,0l-2,5q-7,-4 -14,0z`, scared: `M${mx - 8},${my + 5}q2,-9 8,-9q6,0 8,9q-4,-2 -8,1q-4,-3 -8,-1z`, sad: `M${mx - 6},${my + 3}q6,-5 12,0`, surprised: `M${mx - 5},${my + 2}a5,7 0 1 1 10,0a5,7 0 1 1 -10,0z`, determined: `M${mx - 8},${my + 1}l15,-2` }, open = ["happy", "angry", "scared", "surprised"].includes(mood);
  front += `<path d="${mouth[mood]}" fill="${open ? g("#8c2b3b") : "none"}" stroke="${lip}" stroke-width="${w * .95}" stroke-linecap="round" stroke-linejoin="round"/>` + (mood === "happy" ? `<path d="M${mx - 5},${my + 8}q5,-4 10,0q-5,6 -10,0z" fill="${g("#f58a92")}"/>` : "");
  if (["happy", "guilty", "surprised"].includes(mood) || child) front += [L - 4, R + 4].slice(one ? 1 : 0).map(x => `<ellipse cx="${x}" cy="${eyeY + eh + 8}" rx="8" ry="4" fill="${blush}" opacity=".42"/>`).join("");
  if (mood === "scared") front += `<path d="M32,-14q7,10 0,14q-7,-4 0,-14z" fill="#dff3ff" stroke="#7bb7dd" stroke-width="1.4"/>`;
  if (mood === "sad") front += `<path d="M${R + 5},${eyeY + eh}q6,10 0,14q-6,-4 0,-14z" fill="#dff3ff" stroke="#7bb7dd" stroke-width="1.4"/>`;
  if (older) front += `<path d="M${L - 12},${eyeY + eh + 4}q8,5 15,2M${R + 12},${eyeY + eh + 4}q-8,5 -15,2M-15,28q-4,5 -3,9M15,28q4,5 3,9" fill="none" stroke="${p.line}" stroke-opacity=".4" stroke-width="${w * .6}"/>`;
  if (v.mark === "scar") front += `<path d="M${R - 2},${eyeY + eh + 3}l8,12m-7,-7l6,-3" stroke="${g("#c25a5a")}" stroke-width="2.6" stroke-linecap="round"/>`;
  if (v.mark === "mole") front += `<circle cx="${R + 2}" cy="${eyeY + eh + 7}" r="1.8" fill="${lash}"/>`;
  if (v.mark === "freckles") front += [-24, -18, -13, 13, 18, 24].map((x, i) => `<circle cx="${x + turn}" cy="${eyeY + eh + 6 + i % 2 * 3}" r="1.5" fill="${g("#b9693f")}" opacity=".8"/>`).join("");
  if (v.mark === "glasses") front += [L, R].slice(one ? 1 : 0).map(x => `<circle cx="${one ? 24 : x}" cy="${eyeY}" r="${one ? 12 : 15}" fill="#ffffff" fill-opacity=".16" stroke="${lash}" stroke-width="${w * .95}"/>`).join("") + (one ? "" : `<path d="M${L + 15},${eyeY - 1}Q${turn},${eyeY - 5} ${R - 15},${eyeY - 1}" fill="none" stroke="${lash}" stroke-width="${w * .9}"/>`);
  // ---- Hair over the forehead
  const top = "M-47,12C-60,-80 60,-80 47,12";
  const over: Record<string, string> = {
    straight: top + "L40,-4L33,-20L30,-10L20,-13L16,-8L6,-14L0,-8L-8,-14L-16,-8L-22,-13L-30,-9L-34,-20L-40,-4Z",
    side: top + "Q42,-14 30,-28Q20,-10 -4,-18Q-12,-4 -30,-6Q-34,-14 -34,-20Q-42,-8 -46,10Z",
    eye: top + "Q42,-16 26,-32Q14,-20 6,-26Q-2,4 -14,16Q-26,20 -30,8Q-40,2 -46,10Z",
    none: top + "Q44,-20 28,-34Q0,-44 -28,-34Q-44,-20 -46,10Z",
  };
  const tuft = style === "spiky" ? ink("M-45,10L-42,-22L-30,-8L-24,-28L-12,-8L-2,-30L8,-10L20,-30L26,-10L40,-24L45,10C56,-70 -56,-70 -45,10Z", hair) : style === "buzz" ? ink("M-41,-8C-48,-62 48,-62 41,-8Q34,-32 0,-32Q-34,-32 -41,-8Z", hair) : style === "curly" ? [-34, -20, -5, 10, 25, 37].map((x, i) => `<circle cx="${x}" cy="${-34 + Math.abs(x) * .42 + (i % 2) * 4}" r="15" fill="${hair}" stroke="${p.line}" stroke-width="${w}"/>`).join("") : ink(over[fringe] ?? over.side, hair);
  const locks = style === "long" || style === "bob" ? ink("M-47,4Q-52,40 -40,66Q-33,46 -35,24Q-34,8 -37,-6ZM47,4Q52,40 40,66Q33,46 35,24Q34,8 37,-6Z", hair) : style === "ponytail" || style === "bun" ? ink("M-46,4Q-50,34 -39,52Q-34,36 -36,18Q-35,6 -38,-6ZM46,4Q50,34 39,52Q34,36 36,18Q35,6 38,-6Z", hair) : "";
  front += locks + tuft + (style === "buzz" ? "" : `<path d="M-30,-34Q-4,-50 26,-38" stroke="${shine}" stroke-opacity=".75" stroke-width="5.5" stroke-linecap="round" fill="none"/><path d="M-22,-26Q-4,-36 8,-34" stroke="${shine}" stroke-opacity=".45" stroke-width="3" stroke-linecap="round" fill="none"/>`);
  if (ex.includes("earrings")) front += [-43, 43].slice(one ? 1 : 0).map(x => `<circle cx="${x}" cy="30" r="4.5" fill="${g(accent)}" stroke="${p.line}" stroke-width="${w * .6}"/>`).join("");
  return { back, front: front + hats(p, ex, accent, ink) };
}
function hats(p: Paint, ex: string[], accent: string, ink: (d: string, fill: string, k?: number) => string) {
  let out = "";
  if (ex.includes("hat")) out += ink("M-68,-28Q0,-54 68,-28Q60,-16 0,-24Q-60,-16 -68,-28Z", cel(p, accent, 90, .5)) + ink("M-38,-34Q-42,-88 0,-86Q42,-88 38,-34Q0,-46 -38,-34Z", cel(p, accent, 10, .65)) + `<path d="M-38,-40Q0,-54 38,-40" stroke="${p.line}" stroke-width="7" fill="none" opacity=".6"/>`;
  if (ex.includes("headphones")) out += `<path d="M-48,8C-54,-76 54,-76 48,8" fill="none" stroke="${p.line}" stroke-width="13"/><path d="M-48,8C-54,-76 54,-76 48,8" fill="none" stroke="${p.g(accent)}" stroke-width="7"/>` + ink("M-56,-4h14v30h-14qQ-64,10 -56,-4z".replace("qQ", "Q"), p.g(accent)) + ink("M56,-4h-14v30h14Q64,10 56,-4z", p.g(accent));
  return out;
}

/** Objects, drawn around their own centre at about 200 units tall. */
export function prop(p: Paint, form: string, color: string, light: string): string {
  const { g } = p, w = p.w * 5, c = (x: string, a = 10) => cel(p, x, a, .6), ink = (d: string, fill: string, k = 1) => `<path d="${d}" fill="${fill}" stroke="${p.line}" stroke-width="${w * k}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const shine = light === "none" ? "" : glow(p, g(mix(color, "#fff2b8", .55)), 0, 0, light === "strong" ? 190 : 130, light === "strong" ? .85 : .5);
  const art: Record<string, string> = {
    sword: ink("M-9,30L-9,-190L0,-216L9,-190L9,30Z", c("#dfe7f5", 0)) + ink("M-40,26Q0,40 40,26L36,44Q0,56 -36,44Z", c(color)) + ink("M-8,46h16v56h-16z", c("#5b3a2a")) + ink("M-11,102h22v16h-22z", c(color)),
    lantern: ink("M-14,-108h28v14h-28z", c("#5b3a2a")) + `<path d="M0,-108q-34,-44 0,-52q34,8 0,52" fill="none" stroke="${p.line}" stroke-width="${w}"/>` + ink("M-46,-92h92q26,86 0,170h-92q-26,-84 0,-170z", c(mix(color, "#ffb14a", .4))) + `<path d="M-57,-40H57M-62,-4H62M-57,34H57" stroke="${p.line}" stroke-opacity=".5" stroke-width="${w * .7}"/>` + `<ellipse cy="6" rx="26" ry="46" fill="#fff4c4" opacity=".85"/>` + ink("M-30,78h60v14h-60z", c("#5b3a2a")),
    book: ink("M-92,-62Q-40,-86 0,-58Q40,-86 92,-62V70Q40,48 0,76Q-40,48 -92,70Z", c(color)) + ink("M-82,-66Q-40,-86 0,-62V64Q-40,40 -82,58ZM82,-66Q40,-86 0,-62V64Q40,40 82,58Z", g("#fbf3e2"), .8) + `<path d="M-66,-44q26,-10 50,2M-66,-22q26,-10 50,2M-66,0q26,-10 50,2M16,-42q24,-12 50,-2M16,-20q24,-12 50,-2" stroke="${g("#b59f84")}" stroke-width="5" fill="none"/>`,
    key: ink("M0,-104a42,42 0 1 1 -.1,0zM0,-82a20,20 0 1 0 .1,0z", c(color)) + ink("M-9,-20h18V104h-18z", c(color)) + ink("M9,56h32v16H9zM9,84h24v16H9z", c(color)),
    jar: ink("M-44,-82h88v22h-88z", c("#a9794a")) + ink("M-36,-60h72q34,20 34,60v66q0,30 -30,30h-80q-30,0 -30,-30v-66q0,-40 34,-60z", g(mix(color, "#e9f6ff", .72))) + `<path d="M-58,14Q-20,-6 0,14T58,10V66q0,20 -20,20h-76q-20,0 -20,-20z" fill="${g(color)}" opacity=".85"/><circle cx="-14" cy="34" r="9" fill="#fff" opacity=".8"/><circle cx="20" cy="50" r="6" fill="#fff" opacity=".8"/><path d="M-50,-20v60" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".75"/>`,
    radio: `<path d="M50,-60L92,-150" stroke="${p.line}" stroke-width="${w * 1.4}"/>` + ink("M-96,-60h192q10,0 10,10v110q0,10 -10,10h-192q-10,0 -10,-10v-110q0,-10 10,-10z", c(color)) + `<circle cx="-46" cy="8" r="38" fill="${g("#3b2f38")}" stroke="${p.line}" stroke-width="${w}"/><circle cx="-46" cy="8" r="17" fill="${g("#8b7b88")}"/>` + ink("M14,-36h76v34h-76z", g("#ffe9ae"), .8) + `<circle cx="32" cy="32" r="13" fill="${g("#f2e4cb")}" stroke="${p.line}" stroke-width="${w * .8}"/><circle cx="72" cy="32" r="13" fill="${g("#f2e4cb")}" stroke="${p.line}" stroke-width="${w * .8}"/>`,
    letter: ink("M-94,-60h188v124h-188z", c("#fbf1de")) + `<path d="M-94,-60L0,20L94,-60" fill="none" stroke="${p.line}" stroke-width="${w}"/><circle cy="18" r="20" fill="${g(color)}" stroke="${p.line}" stroke-width="${w * .8}"/>`,
    clock: ink("M0,-100a100,100 0 1 1 -.1,0z", c(color)) + `<circle r="78" fill="${g("#fdf6e6")}" stroke="${p.line}" stroke-width="${w * .8}"/>` + [...Array(12)].map((_, i) => `<path d="M0,-70v10" stroke="${p.line}" stroke-width="5" transform="rotate(${i * 30})"/>`).join("") + `<path d="M0,0V-52M0,0L34,20" stroke="${p.line}" stroke-width="9" stroke-linecap="round"/><circle r="8" fill="${g("#cc3b43")}"/>`,
  };
  return shine + (art[form] ?? art.jar);
}

/** Creatures, standing with their feet at y=0 and about 200 units tall. */
export function creature(p: Paint, v: Values, facing: Facing = "front", fierce = v.part === "enemy"): string {
  const { g } = p, w = p.w * 4, base = colorOf("hairColor", v.color, "#d8492f"), c = (x = base, a = 20) => cel(p, x, a, .66), belly = g(mix(base, "#fff6e8", .7)), ink = (d: string, fill: string, k = 1) => `<path d="${d}" fill="${fill}" stroke="${p.line}" stroke-width="${w * k}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const iris = g(colorOf("eyes", v.eyes, "#eeb02f")), look = facing === "side" ? 14 : 0, eye = (x: number, y: number, r: number) => `<ellipse cx="${x + look}" cy="${y}" rx="${r}" ry="${r * 1.2}" fill="${iris}" stroke="${p.line}" stroke-width="${w * .8}"/><ellipse cx="${x + look}" cy="${y}" rx="${r * (fierce ? .24 : .55)}" ry="${r * .9}" fill="${p.line}"/><circle cx="${x + look - r * .3}" cy="${y - r * .45}" r="${r * .3}" fill="#fff"/>` + (fierce ? `<path d="M${x + look - r * 1.5},${y - r * (x < 0 ? 1.9 : 1)}L${x + look + r * 1.5},${y - r * (x < 0 ? 1 : 1.9)}" stroke="${p.line}" stroke-width="${w * 1.8}" stroke-linecap="round"/>` : "");
  const grin = fierce ? ink("M-24,-94q24,18 48,0l-6,12l-8,-6l-8,9l-8,-9l-10,6z", "#fff", .8) : `<path d="M-9,-98q5,7 9,1q4,6 9,-1" fill="none" stroke="${p.line}" stroke-width="${w * .8}" stroke-linecap="round"/>`;
  const four = (ears: string, tail: string, muzzle: string) => tail + ink("M-46,0Q-54,-66 0,-78Q54,-66 46,0Z", c()) + ink("M-22,0Q-24,-44 0,-52Q24,-44 22,0Z", belly, .6) + ink("M-44,0q0,-16 14,-16t14,16zM16,0q0,-16 14,-16t14,16z", c()) + ears + ink("M-56,-116Q-54,-166 0,-166Q54,-166 56,-116Q50,-76 0,-74Q-50,-76 -56,-116Z", c()) + muzzle + eye(-24, -122, 11) + eye(24, -122, 11) + `<path d="M${look - 5},-106h10l-5,6z" fill="${p.line}"/>` + `<g transform="translate(${look} 0)">${grin}</g>`;
  const whisk = `<path d="M-34,-102l-30,-5M-34,-96l-30,4M34,-102l30,-5M34,-96l30,4" stroke="${p.line}" stroke-width="${w * .5}"/>`;
  switch (v.form) {
    case "cat": return four(ink("M-52,-138L-50,-196L-14,-162ZM52,-138L50,-196L14,-162Z", c()) + ink("M-44,-150L-43,-178L-26,-160ZM44,-150L43,-178L26,-160Z", g("#f7a8b4"), .5), ink("M38,-14Q104,-10 92,-84Q88,-108 72,-98Q78,-40 34,-36Z", c()), whisk);
    case "fox": return four(ink("M-54,-134L-66,-208L-10,-162ZM54,-134L66,-208L10,-162Z", c()) + ink("M-47,-150L-54,-184L-28,-162ZM47,-150L54,-184L28,-162Z", g("#4a3038"), .5), ink("M34,-10Q130,-6 118,-92Q104,-130 82,-110Q84,-56 30,-40Z", c()) + ink("M118,-92Q104,-130 82,-110Q92,-96 118,-92Z", belly, .7), ink("M-50,-100Q-20,-116 0,-104Q20,-116 50,-100Q38,-76 0,-74Q-38,-76 -50,-100Z", belly, .5));
    case "dog": return four(ink("M-50,-150Q-84,-150 -78,-92Q-60,-86 -48,-120ZM50,-150Q84,-150 78,-92Q60,-86 48,-120Z", c(mix(base, "#2a1a24", .35))), ink("M38,-20Q76,-30 78,-74Q64,-82 58,-62Q54,-44 34,-40Z", c()), ink("M-26,-100Q0,-116 26,-100Q24,-78 0,-76Q-24,-78 -26,-100Z", belly, .6));
    case "bird": return ink("M-18,0v-14M18,0v-14", "none") + ink("M-54,-60Q-60,-150 0,-152Q60,-150 54,-60Q44,-10 0,-10Q-44,-10 -54,-60Z", c()) + ink("M-30,-46Q-28,-88 0,-90Q28,-88 30,-46Q22,-14 0,-14Q-22,-14 -30,-46Z", belly, .5) + ink("M-52,-92Q-88,-60 -72,-26Q-50,-34 -44,-60ZM52,-92Q88,-60 72,-26Q50,-34 44,-60Z", c(mix(base, "#241a33", .3))) + ink("M-8,-150q-10,-26 6,-34q0,14 10,18q4,-14 14,-14q0,20 -12,32z", c()) + eye(-22, -116, 11) + eye(22, -116, 11) + ink(`M${look - 10},-104h20l-10,16z`, g("#f2a63b"), .8);
    case "dragon": return ink("M-40,-70Q-120,-150 -130,-70Q-104,-84 -96,-60Q-76,-72 -40,-40ZM40,-70Q120,-150 130,-70Q104,-84 96,-60Q76,-72 40,-40Z", c(mix(base, "#241a33", .28))) + four(ink("M-36,-156Q-54,-190 -40,-206Q-26,-190 -14,-164ZM36,-156Q54,-190 40,-206Q26,-190 14,-164Z", g("#f7ead0")), ink("M34,-10Q100,0 122,-40L140,-30L130,-66L104,-56Q86,-34 30,-34Z", c()), ink("M-26,-100Q0,-114 26,-100Q24,-78 0,-76Q-24,-78 -26,-100Z", belly, .6));
    case "slime": return glow(p, g(base), 0, -60, 150, .35) + ink("M-96,0Q-104,-40 -72,-72Q-40,-136 0,-138Q40,-136 72,-72Q104,-40 96,0Q0,14 -96,0Z", c()) + `<path d="M-60,-66Q-40,-108 -14,-116" stroke="#fff" stroke-width="13" stroke-linecap="round" fill="none" opacity=".75"/>` + `<g transform="translate(0 62)">${eye(-26, -122, 12) + eye(26, -122, 12) + `<g transform="translate(${look} 0)">${grin}</g>`}</g>`;
    case "ghost": return glow(p, g(mix(base, "#ffffff", .5)), 0, -100, 190, .5) + ink("M-62,-8Q-72,-186 0,-190Q72,-186 62,-8Q46,-30 32,-6Q16,-30 0,-6Q-16,-30 -32,-6Q-46,-30 -62,-8Z", c(mix(base, "#ffffff", .62))) + eye(-22, -126, 12) + eye(22, -126, 12) + `<g transform="translate(${look} 0)">${grin}</g>`;
    default: return ink("M-104,0Q-130,-120 -60,-170Q0,-200 60,-170Q130,-120 104,0Q0,16 -104,0Z", c(mix(base, "#1a1226", .5))) + ink("M-70,-160Q-104,-230 -60,-246Q-60,-200 -30,-178ZM70,-160Q104,-230 60,-246Q60,-200 30,-178Z", g("#efe2cf")) + ink("M-104,-60Q-160,-40 -146,10l22,-10l8,14l14,-14zM104,-60Q160,-40 146,10l-22,-10l-8,14l-14,-14z", c(mix(base, "#1a1226", .5))) + [[-34, -128], [34, -128]].map(([x, y]) => glow(p, iris, x + look, y, 44, .8)).join("") + eye(-34, -128, 14) + eye(34, -128, 14) + ink("M-54,-84Q0,-60 54,-84L44,-50L30,-64L16,-44L0,-62L-16,-44L-30,-64L-44,-50Z", "#fff", .8);
  }
}
