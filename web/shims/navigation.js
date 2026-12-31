export const toHash = href => href === "/" ? "#home" : href.startsWith("/p/") ? "#p-" + href.slice(3) : href.startsWith("/read/") ? "#read-" + href.slice(6).replace(/\?(chapter|draft)=/, "-$1-") : "#" + href.slice(1);
export const go = href => { location.hash = toHash(href); };
export const useRouter = () => ({ push: go });
