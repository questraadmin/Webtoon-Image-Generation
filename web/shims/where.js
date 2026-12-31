// Pages on Claude only support plain names after the #, so everything the reading page needs is in one name:
// #read-<project>, #read-<project>-chapter-<id> or #read-<project>-draft-<id>.
const at = () => location.hash.match(/^#read-([0-9a-f-]{36})(?:-(chapter|draft)-([0-9a-f-]{36}))?$/) ?? [];
export const MOVED = "hashchange";
export const where = () => { const [, , kind, id] = at(); return new URLSearchParams(kind ? { [kind]: id } : {}); };
export const turnTo = chapter => { location.hash = `#read-${at()[1]}` + (chapter ? `-chapter-${chapter}` : ""); };
