import { toHash } from "./navigation.js";
export default function Link({ href, ...rest }) { return <a href={toHash(href)} {...rest} />; }
