import { flushSync } from "react-dom";

// What a change does to rows besides moving them within the list: some leave it or come into it,
// maybe from the side where the other list's tab is.
export type Motion = { way: "leave" | "come"; side?: "left" | "right" };

let latest = 0;

// Applies a change to a list so that it can be followed: the browser takes a picture of the page
// before and after, and each row slides from where it was to where it is. A row that leaves fades
// (or slides off toward the other list) before the rest close up; for one that comes, room is made
// first (how, in styles.css). Without view transitions, or with less motion asked for, the change
// is made at once.
export function animate(update: () => void, motion?: Motion) {
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  const root = document.documentElement;
  const id = ++latest;
  const mark = (name: "way" | "side", value: string | undefined) => (value ? (root.dataset[name] = value) : delete root.dataset[name]);
  mark("way", motion?.way);
  mark("side", motion?.side);
  document
    .startViewTransition(() => flushSync(update))
    .finished.finally(() => {
      if (id !== latest) return;
      mark("way", undefined);
      mark("side", undefined);
    });
}
