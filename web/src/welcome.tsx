import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { api } from "./api";
import { CheckIcon, CloseIcon, PageMenuIcon, ShareIcon } from "./icons";
import { describeError } from "./passkeys";
import { useSession } from "./session";
import { ErrorText } from "./ui";

// The はじめに card above the lists: the few things worth doing first, each ticked off by what has
// actually happened (someone joined, the app was opened from the home screen, an assistant
// connected), never by a checkbox. It goes away once they are all done, or for good when closed.

type Onboarding = { dismissed: boolean; familyJoined: boolean; assistantConnected: boolean };
type Step = "invite" | "home" | "assistant";

// Where adding to the home screen can be shown step by step: Safari's share menu on an iPhone or
// iPad (which says it is a Mac, but has a touch screen), Chrome's menu on Android. On a computer
// the step is left out.
export function homeScreenPlatform(): "ios" | "android" | null {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return null;
}

// Opened from the home screen, the app runs on its own, without the browser around it. This is
// the one step that belongs to the device rather than the person.
export const fromHomeScreen = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

// Once closed, the card is not asked about again while the app stays open.
let closed = false;

export function Welcome() {
  const { state } = useSession();
  const [path] = useLocation();
  const search = useSearch();
  const [onboarding, setOnboarding] = useState<Onboarding | null>(null);
  const [open, setOpen] = useState<Step | null>(null);

  // Asked again whenever the page comes back into view: back from sending the invite, or from
  // connecting an assistant in another tab.
  const load = useCallback(() => {
    if (!closed) api.get<Onboarding>("/api/onboarding").then(setOnboarding, () => {});
  }, []);
  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  if (state.status !== "in" || !onboarding || onboarding.dismissed || closed) return null;
  const { me } = state;
  const admin = me.user.role === "admin";
  const platform = homeScreenPlatform();
  const steps: { key: Step; done: boolean }[] = [
    ...(admin ? [{ key: "invite" as const, done: onboarding.familyJoined }] : []),
    ...(platform ? [{ key: "home" as const, done: fromHomeScreen() }] : []),
    { key: "assistant", done: onboarding.assistantConnected },
  ];
  const left = steps.filter((s) => !s.done).length;
  if (left === 0) return null;

  function dismiss() {
    closed = true;
    setOnboarding((current) => current && { ...current, dismissed: true });
    api.post("/api/onboarding/dismiss").catch(() => {});
  }
  const toggle = (key: Step) => setOpen((current) => (current === key ? null : key));

  return (
    <section className="welcome" aria-labelledby="welcome">
      <div className="welcome-bar">
        <h2 id="welcome">はじめに</h2>
        <span className="muted">あと {left} つ</span>
        <button className="icon" aria-label="はじめにを閉じる" onClick={dismiss}>
          <CloseIcon />
        </button>
      </div>
      {admin ? (
        <p>家のリストができました。セットアップを続けましょう。</p>
      ) : (
        <>
          <p>
            {me.user.displayName}さん、{me.household.name}のリストへようこそ。
          </p>
          <dl>
            <dt>買い物</dt>
            <dd>チェックすると「買った」に移ります</dd>
            <dt>冷蔵庫</dt>
            <dd>家にあるもの。使い切ったら外します</dd>
            <dt>レシピ</dt>
            <dd>作りたい料理と、作った記録</dd>
          </dl>
          <h3>やること</h3>
        </>
      )}
      <ul className="plain welcome-steps">
        {steps.map(({ key, done }) => {
          if (key === "invite") {
            return done ? (
              <Done key={key} title="家族を招待する" note="家族が参加しました" />
            ) : (
              <Opens key={key} title="家族を招待する" note="招待リンクを作って、LINE などで送ります" open={open === key} onToggle={() => toggle(key)}>
                <InviteLink householdName={me.household.name} />
              </Opens>
            );
          }
          if (key === "home") {
            return done ? (
              <Done key={key} title="ホーム画面に追加する" note="ホーム画面から開きました" />
            ) : (
              <Opens key={key} title="ホーム画面に追加する" note="アプリのように、すぐ開けます" open={open === key} onToggle={() => toggle(key)}>
                <HomeScreenSteps platform={platform!} />
              </Opens>
            );
          }
          return done ? (
            <Done key={key} title="Claude や ChatGPT とつなぐ" note="つながりました" />
          ) : (
            <li key={key} className="step">
              <Link href="/assistants" state={{ from: search ? `${path}?${search}` : path }} className="step-row">
                <span className="step-mark" />
                <span className="step-text">
                  <strong>Claude や ChatGPT とつなぐ</strong>
                  <span>{admin ? "話しかけるだけで、リストが動きます" : "使っている人だけ。話しかけるだけで、リストが動きます"}</span>
                </span>
                <span className="step-chevron" aria-hidden="true">
                  ›
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Done({ title, note }: { title: string; note: string }) {
  return (
    <li className="step done">
      <div className="step-row">
        <span className="step-mark">
          <CheckIcon />
        </span>
        <span className="step-text">
          <strong>{title}</strong>
          <span>{note}</span>
        </span>
      </div>
    </li>
  );
}

// A step that opens in place to show what to do; its note gives way to that while open.
function Opens({ title, note, open, onToggle, children }: { title: string; note: string; open: boolean; onToggle(): void; children: ReactNode }) {
  return (
    <li className="step">
      <button className="step-row" aria-expanded={open} onClick={onToggle}>
        <span className="step-mark" />
        <span className="step-text">
          <strong>{title}</strong>
          {!open && <span>{note}</span>}
        </span>
        <span className="step-chevron" aria-hidden="true">
          ›
        </span>
      </button>
      {open && <div className="step-body">{children}</div>}
    </li>
  );
}

export type MadeLink = { url: string; expiresAt: number };

// A link to join with, made by the admin. `forUserId` makes one for a member who has lost their
// passkeys, to make a new one.
export async function makeLink(forUserId?: string): Promise<MadeLink> {
  const created = await api.post<{ path: string; expiresAt: number }>("/api/invites", forUserId ? { forUserId } : {});
  return { url: `${window.location.origin}${created.path}`, expiresAt: created.expiresAt };
}

// The invite made right here, here and in the settings. `label` is the button's words where the
// card's step title does not already say it is for the family.
export function InviteLink({ householdName, label = "招待リンクを作る" }: { householdName: string; label?: string }) {
  const [link, setLink] = useState<MadeLink | null>(null);
  const [error, setError] = useState("");

  async function create() {
    setError("");
    try {
      setLink(await makeLink());
    } catch (e) {
      setError(describeError(e));
    }
  }

  return (
    <>
      <p>このリンクを家族に送ってください。開いた人は、自分の端末でパスキーを作って参加します。</p>
      {link ? (
        <SendLink link={link} name="招待リンク" text={`${householdName}のリストに招待します`}>
          家族 1 人に 1 つずつ作ってください。
        </SendLink>
      ) : (
        <button className="primary wide" onClick={create}>
          {label}
        </button>
      )}
      <ErrorText>{error}</ErrorText>
    </>
  );
}

// A link made to hand to one person: to copy, or to give to the share sheet (LINE, mail,
// messages) where there is one, with how long it lasts. `name` is the field's.
export function SendLink({ link, name, text, children }: { link: MadeLink; name: string; text: string; children?: ReactNode }) {
  return (
    <>
      <div className="add">
        <input readOnly value={link.url} aria-label={name} onFocus={(e) => e.currentTarget.select()} />
        <button onClick={() => navigator.clipboard?.writeText(link.url).catch(() => {})}>コピー</button>
      </div>
      {typeof navigator.share === "function" && (
        <button className="primary wide" onClick={() => navigator.share({ text, url: link.url }).catch(() => {})}>
          LINE などで送る
        </button>
      )}
      <p className="muted">
        {new Date(link.expiresAt * 1000).toLocaleDateString("ja-JP", { month: "long", day: "numeric" })}まで、1 回だけ使えます。{children}
      </p>
    </>
  );
}

export function HomeScreenSteps({ platform }: { platform: "ios" | "android" }) {
  // Safari's compact layout (the default since iOS 26) keeps 共有 in the page menu; the 下 and 上
  // layouts, and older iOS, have a share button at the bottom instead. A page cannot tell which.
  return platform === "ios" ? (
    <>
      <ol>
        <li>
          アドレス欄の左端のボタン <PageMenuIcon /> を押す
        </li>
        <li>「共有」を選ぶ</li>
        <li>下にスクロールして「ホーム画面に追加」を選ぶ</li>
        <li>右上の「追加」を押す</li>
      </ol>
      <p className="muted">
        iPhone の Safari での手順です。画面の下に共有ボタン <ShareIcon /> があるときは、それを押して 3 に進みます。
      </p>
    </>
  ) : (
    <>
      <ol>
        <li>右上のメニュー（︙）を押す</li>
        <li>「ホーム画面に追加」または「アプリをインストール」を選ぶ</li>
        <li>「インストール」を押す</li>
      </ol>
      <p className="muted">Android の Chrome での手順です</p>
    </>
  );
}
