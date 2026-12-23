import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "@fontsource/comic-neue/latin-700.css";
import "@fontsource/bangers/latin.css";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@tabler/icons-webfont/dist/tabler-icons-outline.min.css";
import "./globals.css";

export const metadata = { title: "Manga Studio" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
