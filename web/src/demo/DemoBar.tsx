import { useLayoutEffect, useRef } from "react";
import { useLocation } from "wouter";

const REPOSITORY = "https://github.com/SogoKato/ienolist";

// What the demo cannot do, on the pages where it shows.
function cannot(path: string): string | null {
  if (path === "/settings") return "招待、パスキー、Claude や ChatGPT との接続は、デモでは使えません。";
  if (path === "/assistants" || path === "/authorize") return "Claude や ChatGPT との接続は、デモでは使えません。";
  if (path === "/login" || path === "/setup" || path.startsWith("/join/")) return "パスキーは、デモでは使えません。再読み込みすると、ログインした状態に戻ります。";
  return null;
}

// Always at the foot of the screen: that this is a demo, that nothing typed leaves the page, and
// where the app itself is. The page keeps room for it (--demo-bar, in demo.css).
export function DemoBar() {
  const [path] = useLocation();
  const bar = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty("--demo-bar", `${bar.current!.offsetHeight}px`));
    observer.observe(bar.current!);
    return () => observer.disconnect();
  }, []);
  const note = cannot(path);
  return (
    <aside className="demo-bar" ref={bar} aria-label="デモについて">
      <p>
        これはデモです。入力した内容はどこにも送られません。
        <a href={REPOSITORY} target="_blank" rel="noopener">
          GitHub
        </a>
      </p>
      {note && <p>{note}</p>}
    </aside>
  );
}
