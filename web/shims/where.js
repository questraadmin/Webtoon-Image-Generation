const at = () => location.hash.split("?");
export const MOVED = "hashchange";
export const where = () => new URLSearchParams(at()[1] ?? "");
export const turnTo = chapter => history.pushState(null, "", at()[0] + (chapter ? `?chapter=${chapter}` : ""));
