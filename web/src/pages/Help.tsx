import { useState, type ReactNode } from "react";
import type { List } from "../api";
import { LinkIcon, PhotoIcon } from "../icons";
import { LinkFromHere, openedFrom } from "../nav";
import { useSession } from "../session";
import { Page } from "../ui";
import { fromHomeScreen, homeScreenPlatform, HomeScreenSteps } from "../welcome";

// How the app is meant to be used, in one page behind the ? in the header: what the lists and the
// recipes are for, what to ask an assistant there, and answers to what people get stuck on. The
// part for the tab it was opened from comes first, open; opened from anywhere else, all are closed.

type Part = "lists" | "recipes" | "home" | "trouble";

// The tab the help was opened from, and the list when it was one of the lists.
function origin(): { part: "lists" | "recipes" | null; list: List | null } {
  const from = openedFrom();
  if (!from) return { part: null, list: null };
  const url = new URL(from, window.location.origin);
  if (url.pathname.startsWith("/recipes")) return { part: "recipes", list: null };
  if (url.pathname === "/") return { part: "lists", list: url.searchParams.get("list") === "fridge" ? "fridge" : "shopping" };
  return { part: null, list: null };
}

export function Help() {
  const { state } = useSession();
  const [{ part: first, list }] = useState(origin);
  const [open, setOpen] = useState<Set<Part>>(() => new Set(first ? [first] : []));
  if (state.status !== "in") return null;
  const { me } = state;
  const name = me.household.name;
  const platform = homeScreenPlatform();

  const toggle = (part: Part) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(part)) next.add(part);
      return next;
    });
  const fold = (part: Part, title: string, body: ReactNode) => (
    <Fold key={part} title={title} open={open.has(part)} onToggle={() => toggle(part)}>
      {body}
    </Fold>
  );
  const parts: Record<"lists" | "recipes", ReactNode> = {
    lists: fold("lists", "リストの使い方", <ListsHelp list={list} name={name} />),
    recipes: fold("recipes", "レシピの使い方", <RecipesHelp name={name} />),
  };

  return (
    <Page title="使い方" at="help">
      {first && <div className="help-card">{parts[first]}</div>}
      <div className="help-card">
        {first !== "lists" && parts.lists}
        {first !== "recipes" && parts.recipes}
        <div className="help-part">
          <LinkFromHere href="/assistants" className="help-row">
            <span>Claude や ChatGPT とつなぐ</span>
            <span className="step-chevron" aria-hidden="true">
              ›
            </span>
          </LinkFromHere>
        </div>
        {/* Only where it can be done, and while it has not been. */}
        {platform && !fromHomeScreen() && fold("home", "ホーム画面に追加する", <HomeScreenSteps platform={platform} />)}
        {fold("trouble", "困ったとき", <Trouble name={name} admin={me.user.role === "admin"} />)}
      </div>
    </Page>
  );
}

// A part of the help, its title a heading that opens and closes it.
function Fold({ title, open, onToggle, children }: { title: string; open: boolean; onToggle(): void; children: ReactNode }) {
  return (
    <div className="help-part">
      <h2>
        <button className="help-row" aria-expanded={open} onClick={onToggle}>
          <span>{title}</span>
          <span className="step-chevron" aria-hidden="true">
            ›
          </span>
        </button>
      </h2>
      {open && <div className="help-body">{children}</div>}
    </div>
  );
}

function ListsHelp({ list, name }: { list: List | null; name: string }) {
  return (
    <>
      <ListLoop at={list} />
      <ul className="help-points">
        <li>チェックしても消えません。「買った」に移り、残りと見分けられます。もう一度押すと戻ります。</li>
        <li>買い終わったら「まとめて冷蔵庫へ移す」。冷蔵庫のリストに入ります。</li>
        <li>冷蔵庫のリストには、調味料や乾物など、台所にあるものも入れておけます。</li>
        <li>使い切ったらチェック。また買うなら「まとめて買い物リストへ移す」、もう買わないなら横の ▾ から「まとめて削除」。1 つだけなら、行のボタンで、チェックせずに移したり消したりできます。</li>
      </ul>
      <Asks
        name={name}
        asks={[
          { sent: { kind: "photo", label: "レシートの写真と" }, ask: "買ったものを冷蔵庫に入れて" },
          { ask: "肉じゃがの材料で、冷蔵庫にないものを買い物リストに入れて" },
          { ask: "冷蔵庫にあるもので、夕飯を考えて" },
        ]}
      />
    </>
  );
}

// The way things go round the two lists: ticked, they move to the done part of the list, and
// from there all at once to the other list. The list the help was opened from is lit.
function ListLoop({ at }: { at: List | null }) {
  const list = (key: List) => (key === at ? "loop-list here" : "loop-list");
  return (
    <svg
      className="loop"
      viewBox="0 0 310 196"
      role="img"
      aria-label="買い物でチェックすると「買った」に移り、まとめて冷蔵庫へ移すと冷蔵庫に入ります。冷蔵庫でチェックすると「使い切った」に移り、まとめて買い物リストへ移すと買い物に戻ります。"
    >
      <defs>
        <marker id="loop-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" className="loop-head" />
        </marker>
      </defs>
      <g className={list("shopping")}>
        <rect x="0.5" y="8.5" width="111" height="39" rx="19.5" />
        <text x="56" y="33">
          買い物
        </text>
      </g>
      <g className="loop-state">
        <rect x="198" y="8" width="112" height="40" rx="20" />
        <text x="254" y="33">
          ✓ 買った
        </text>
      </g>
      <g className={list("fridge")}>
        <rect x="198.5" y="148.5" width="111" height="39" rx="19.5" />
        <text x="254" y="173">
          冷蔵庫
        </text>
      </g>
      <g className="loop-state">
        <rect x="0" y="148" width="112" height="40" rx="20" />
        <text x="56" y="173">
          ✓ 使い切った
        </text>
      </g>
      <g className="loop-arrows" markerEnd="url(#loop-arrow)">
        <path d="M118 28H192" />
        <path d="M254 54V142" />
        <path d="M192 168H118" />
        <path d="M56 142V54" />
      </g>
      <g className="loop-label">
        <text x="155" y="21">
          チェック
        </text>
        <text x="155" y="161">
          チェック
        </text>
        <text x="246" y="94" className="end">
          まとめて
        </text>
        <text x="246" y="110" className="end">
          冷蔵庫へ
        </text>
        <text x="64" y="94" className="start">
          まとめて
        </text>
        <text x="64" y="110" className="start">
          買い物へ
        </text>
      </g>
    </svg>
  );
}

function RecipesHelp({ name }: { name: string }) {
  return (
    <>
      <ul className="help-points">
        <li>作りたい料理や、よく作る料理を残しておく場所です。材料や作り方は書かなくても、URL か本のページがあれば十分です。</li>
        <li>作ったら、レシピを開いて「作った」を押します。回数と最後に作った日が、一覧に出ます。</li>
        <li>タグを付けておくと、一覧の上のタグを押して絞り込めます。</li>
      </ul>
      <Asks
        name={name}
        asks={[
          { sent: { kind: "link", label: "レシピのページの URL と" }, ask: "このレシピを登録して" },
          { sent: { kind: "photo", label: "本のページの写真と" }, ask: "『きょうの料理』の 42 ページとして登録して" },
          { ask: "しばらく作っていないものから、今週の夕飯を 3 つ選んで" },
          { ask: "今日、肉じゃがを作ったと記録して" },
        ]}
      />
    </>
  );
}

// What to ask an assistant about this part, to copy, shown whether one is connected or not: it is
// what makes connecting one worth it. `sent` is what goes along with the words.
function Asks({ name, asks }: { name: string; asks: { ask: string; sent?: { kind: "photo" | "link"; label: string } }[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  return (
    <div className="asks">
      <h3>Claude や ChatGPT に頼むなら</h3>
      <ul className="plain">
        {asks.map(({ ask, sent }) => (
          <li key={ask}>
            <span className="ask">
              {sent && (
                <span className="ask-sent">
                  {sent.kind === "photo" ? <PhotoIcon /> : <LinkIcon />}
                  {sent.label}
                </span>
              )}
              <span>「{ask}」</span>
            </span>
            <button className="quiet" onClick={() => navigator.clipboard?.writeText(ask).then(() => setCopied(ask), () => {})}>
              {copied === ask ? "コピーしました" : "コピー"}
            </button>
          </li>
        ))}
      </ul>
      <p className="muted">ふだんの言葉で頼めます。リストを見てくれないときは、頭に「{name}の」と付けてください。</p>
      <LinkFromHere href="/assistants" className="more">
        ほかの例文、接続方法を見る ›
      </LinkFromHere>
    </div>
  );
}

function Trouble({ name, admin }: { name: string; admin: boolean }) {
  const [copied, setCopied] = useState(false);
  const address = window.location.origin;
  return (
    <div className="trouble">
      <div>
        <h3>スマホを替えた・なくした</h3>
        <p>
          同じ Apple アカウントや Google アカウントのスマホなら、パスキーが引き継がれるので、そのまま入れます。
          {/* Only the admin makes the links to get back in, and not for themselves. */}
          {admin ? "管理者がすべての端末をなくすと入れなくなるので、設定の「パスキー」で、別の端末にも追加しておいてください。" : "入れないときは、管理者に「パスキー再登録のリンク」を作ってもらってください。"}
        </p>
      </div>
      <div>
        <h3>パソコンでも使いたい</h3>
        <p>パソコンで次のアドレスを開き、「パスキーでログイン」を押して、出てきた QR コードをスマホで読み取ります。</p>
        <span className="address">
          <code>{address}</code>
          <button className="quiet" onClick={() => navigator.clipboard?.writeText(address).then(() => setCopied(true), () => {})}>
            {copied ? "コピーしました" : "コピー"}
          </button>
        </span>
      </div>
      <div>
        <h3>Claude や ChatGPT がリストを見てくれない</h3>
        <p>
          頭に「{name}の」と付けて頼んでください。それでも見てくれないときは、Claude や ChatGPT の設定で、「{name}」の接続がオンになっているか確かめてください。
        </p>
      </div>
    </div>
  );
}
