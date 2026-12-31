/** Which chapter the reading page is on, kept in the address so that Back works. The one-page build has its own version. */
export const MOVED = "popstate";
export const where = () => new URLSearchParams(location.search);
export const turnTo = (chapter?: string) => history.pushState(null, "", chapter ? `?chapter=${chapter}` : location.pathname);
