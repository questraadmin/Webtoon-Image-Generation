export const join = (...p) => p.join("/").replace(/\/+/g, "/");
export const resolve = p => p.startsWith("/") ? p : "/app/" + p;
