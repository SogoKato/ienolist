// The demo's server, in the page: what src/http would answer to the calls the web app makes, with
// the same paths, shapes and statuses, kept in memory while the page stays open (a reload starts
// over from the made-up household below). What needs a real server (invites, passkeys,
// assistants) answers that the demo cannot do it.

import type { Book, Connection, Cook, Item, List, Me, Member, Passkey, Recipe, Status, Tag } from "../api";

type StoredRecipe = Omit<Recipe, "book" | "cookCount" | "lastCookedOn" | "body"> & { bookId: string | null; body: string | null };
type StoredBook = { id: string; title: string; createdAt: string };
type Store = { items: Item[]; recipes: StoredRecipe[]; books: StoredBook[]; cooks: Cook[] };

const STATUSES: Record<List, { open: Status; done: Status }> = {
  shopping: { open: "to_buy", done: "bought" },
  fridge: { open: "in_stock", done: "used_up" },
};
// The same limits as src/db/schema.ts.
const NAME_MAX = 500;
const NOTE_MAX = 2000;
const TITLE_MAX = 200;
const URL_MAX = 2000;
const BODY_MAX = 20000;
const PAGE_MAX = 20;
const TAG_MAX = 30;
const TAGS_PER_RECIPE = 20;

const CANNOT = {
  invite: "デモでは招待リンクを作れません。",
  passkey: "デモではパスキーを使えません。再読み込みすると、ログインした状態に戻ります。",
  assistant: "デモでは Claude や ChatGPT とつなげません。",
};

class Refused extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const invalid = (message: string) => new Refused(400, message);
const notFound = (what: string) => new Refused(404, `${what}が見つかりません`);

const json = (status: number, data: unknown) =>
  status === 204 ? new Response(null, { status }) : new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

// The day `days` before today, in the person's own time zone, YYYY-MM-DD.
function dayBefore(now: Date, days: number): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function text(value: unknown, field: string, max: number): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw invalid(`${field}は文字で入れてください`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw invalid(`${field}は ${max} 文字までです`);
  return trimmed === "" ? null : trimmed;
}
function required(value: unknown, field: string, max: number): string {
  const trimmed = text(value, field, max);
  if (!trimmed) throw invalid(`${field}を入れてください`);
  return trimmed;
}
function webUrl(value: unknown): string | null {
  const url = text(value, "URL", URL_MAX);
  if (url === null) return null;
  if (!URL.canParse(url) || !["http:", "https:"].includes(new URL(url).protocol)) throw invalid("URL は http か https で始まるものにしてください");
  return url;
}
function tagList(value: unknown): string[] {
  if (!Array.isArray(value)) throw invalid("タグの形が違います");
  const tags = [
    ...new Set(
      value.map((v) => {
        const tag = typeof v === "string" ? v.trim().replace(/^#+/, "") : "";
        if (tag.length === 0 || tag.length > TAG_MAX) throw invalid(`タグは 1〜${TAG_MAX} 文字です`);
        if (/[\s,、，]/.test(tag)) throw invalid(`タグに空白や読点は使えません: ${tag}`);
        return tag;
      }),
    ),
  ];
  if (tags.length > TAGS_PER_RECIPE) throw invalid(`タグは ${TAGS_PER_RECIPE} 個までです`);
  return tags;
}
function date(value: unknown): string {
  const match = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (match) {
    const [y, m, d] = match.slice(1).map(Number);
    const at = new Date(Date.UTC(y, m - 1, d));
    if (at.getUTCFullYear() === y && at.getUTCMonth() === m - 1 && at.getUTCDate() === d) return value as string;
  }
  throw invalid("日付の形が違います");
}

export function createServer(now: () => Date = () => new Date()) {
  const start = now();
  let next = 0;
  const newId = () => `demo-${String(++next).padStart(6, "0")}`;
  const store = seed(start, newId);
  const stamp = () => now().toISOString();
  const seconds = (days: number) => Math.floor(start.getTime() / 1000) - days * 86400;

  const me: Me = { user: { id: "u-taki", displayName: "たき", role: "admin" }, household: { id: "h-tanuki-nagaya", name: "たぬき長屋" } };
  const members: Member[] = [
    { id: "u-taki", displayName: "たき", role: "admin" },
    { id: "u-genbei", displayName: "源兵衛", role: "member" },
    { id: "u-kamekichi", displayName: "亀吉", role: "member" },
    { id: "u-hatsu", displayName: "はつ", role: "member" },
  ];
  const passkeys: Passkey[] = [{ id: "pk-1", deviceName: "iPhone", createdAt: seconds(120), lastUsedAt: seconds(1) }];
  const connections: Connection[] = [];

  // --- the lists ---

  function item(id: string): Item {
    const found = store.items.find((i) => i.id === id);
    if (!found) throw notFound("品目");
    return found;
  }
  const listOf = (value: unknown): List => {
    if (value !== "shopping" && value !== "fridge") throw invalid("リストの名前が違います");
    return value;
  };
  const statusFor = (list: List, value: unknown): Status => {
    const status = Object.values(STATUSES[list]).find((s) => s === value);
    if (!status) throw invalid("状態の名前が違います");
    return status;
  };
  // All of them or none, in list order, like the real one.
  const several = (ids: unknown): Item[] => {
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 90) throw invalid("品目を 1〜90 個選んでください");
    const found = store.items.filter((i) => ids.includes(i.id));
    if (found.length !== new Set(ids).size) throw notFound("品目");
    return found;
  };

  // --- the recipes ---

  function recipe(id: string): StoredRecipe {
    const found = store.recipes.find((r) => r.id === id);
    if (!found) throw notFound("レシピ");
    return found;
  }
  const cooksOf = (id: string) => store.cooks.filter((c) => c.recipeId === id).sort((a, b) => b.cookedOn.localeCompare(a.cookedOn) || b.id.localeCompare(a.id));
  function recipeJson(r: StoredRecipe, withBody: boolean): Recipe {
    const { bookId, body, ...rest } = r;
    const book = store.books.find((b) => b.id === bookId);
    const cooks = cooksOf(r.id);
    return {
      ...rest,
      book: book ? { id: book.id, title: book.title } : null,
      tags: [...r.tags].sort(),
      ...(withBody ? { body } : {}),
      cookCount: cooks.length,
      lastCookedOn: cooks[0]?.cookedOn ?? null,
    };
  }
  // A book is given by its title: that book if there is one, otherwise a new one.
  function bookId(title: string): string {
    const found = store.books.find((b) => b.title === title);
    if (found) return found.id;
    const book = { id: newId(), title, createdAt: stamp() };
    store.books.push(book);
    return book.id;
  }
  // Only the given fields change; taking the book away takes the page with it. All of them are
  // checked before any is written.
  function writeRecipe(r: StoredRecipe, input: Record<string, unknown>) {
    const title = input.title === undefined ? r.title : required(input.title, "料理名", TITLE_MAX);
    const url = input.url === undefined ? r.url : webUrl(input.url);
    const body = input.body === undefined ? r.body : text(input.body, "作り方やメモ", BODY_MAX);
    const book = input.book === undefined ? undefined : text(input.book, "本の名前", TITLE_MAX);
    const page = book === null ? null : input.page === undefined ? r.page : text(input.page, "ページ", PAGE_MAX);
    if (page && !(book === undefined ? r.bookId : book)) throw invalid("ページは本と一緒に入れてください");
    const tags = input.tags === undefined ? r.tags : tagList(input.tags);
    Object.assign(r, { title, url, body, page, tags, bookId: book === undefined ? r.bookId : book && bookId(book) });
  }

  type Handler = (match: string[], query: URLSearchParams, body: Record<string, unknown>) => [number, unknown];
  const routes: [string, RegExp, Handler][] = [
    ["GET", /^\/api\/me$/, () => [200, me]],
    ["GET", /^\/api\/setup$/, () => [200, { initialized: true, needsSetupToken: false }]],
    // The はじめに card is about inviting and connecting, which the demo cannot do.
    ["GET", /^\/api\/onboarding$/, () => [200, { dismissed: true, familyJoined: true, assistantConnected: false }]],
    ["POST", /^\/api\/onboarding\/dismiss$/, () => [204, null]],
    ["POST", /^\/api\/logout$/, () => [204, null]],
    ["GET", /^\/api\/members$/, () => [200, { members }]],
    ["GET", /^\/api\/passkeys$/, () => [200, { passkeys }]],
    ["GET", /^\/api\/connections$/, () => [200, { connections }]],

    ["GET", /^\/api\/items$/, (_, query) => {
      const list = query.get("list");
      const status = query.get("status");
      return [200, { items: store.items.filter((i) => (!list || i.list === list) && (!status || i.status === status)) }];
    }],
    ["POST", /^\/api\/items$/, (_, __, body) => {
      const list = listOf(body.list);
      const t = stamp();
      const created: Item = {
        id: newId(),
        list,
        status: body.status === undefined ? STATUSES[list].open : statusFor(list, body.status),
        name: required(body.name, "名前", NAME_MAX),
        note: text(body.note, "メモ", NOTE_MAX),
        createdAt: t,
        updatedAt: t,
      };
      store.items.push(created);
      return [201, created];
    }],
    ["GET", /^\/api\/items\/([^/]+)$/, ([id]) => [200, item(id)]],
    ["PATCH", /^\/api\/items\/([^/]+)$/, ([id], _, body) => {
      const found = item(id);
      if (body.name === undefined && body.status === undefined && body.note === undefined) throw invalid("変えるものがありません");
      const name = body.name === undefined ? found.name : required(body.name, "名前", NAME_MAX);
      const status = body.status === undefined ? found.status : statusFor(found.list, body.status);
      const note = body.note === undefined ? found.note : text(body.note, "メモ", NOTE_MAX);
      Object.assign(found, { name, status, note, updatedAt: stamp() });
      return [200, found];
    }],
    ["POST", /^\/api\/items\/move$/, (_, __, body) => {
      const to = listOf(body.to);
      const status = body.status === undefined ? STATUSES[to].open : statusFor(to, body.status);
      const moving = several(body.ids);
      if (moving.some((i) => i.list === to)) throw invalid("すでにそのリストにあります");
      const t = stamp();
      for (const i of moving) Object.assign(i, { list: to, status, updatedAt: t });
      return [200, { items: moving }];
    }],
    ["POST", /^\/api\/items\/delete$/, (_, __, body) => {
      const gone = several(body.ids);
      store.items = store.items.filter((i) => !gone.includes(i));
      return [204, null];
    }],

    ["GET", /^\/api\/recipes$/, (_, query) => {
      const q = query.get("q")?.trim() ?? "";
      const tags = query.getAll("tag");
      const book = query.get("book");
      const found = store.recipes
        .filter((r) => !q || r.title.includes(q) || r.body?.includes(q))
        .filter((r) => tags.every((t) => r.tags.includes(t)))
        .filter((r) => book === null || r.bookId === book)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id));
      return [200, { recipes: found.map((r) => recipeJson(r, false)) }];
    }],
    ["POST", /^\/api\/recipes$/, (_, __, body) => {
      const t = stamp();
      const r: StoredRecipe = { id: newId(), title: "", url: null, bookId: null, page: null, tags: [], body: null, createdAt: t, updatedAt: t };
      writeRecipe(r, { ...body, title: body.title ?? "" });
      store.recipes.push(r);
      return [201, recipeJson(r, true)];
    }],
    ["GET", /^\/api\/recipes\/([^/]+)$/, ([id]) => [200, recipeJson(recipe(id), true)]],
    ["PATCH", /^\/api\/recipes\/([^/]+)$/, ([id], _, body) => {
      const r = recipe(id);
      if (Object.values(body).every((v) => v === undefined)) throw invalid("変えるものがありません");
      writeRecipe(r, body);
      r.updatedAt = stamp();
      return [200, recipeJson(r, true)];
    }],
    ["DELETE", /^\/api\/recipes\/([^/]+)$/, ([id]) => {
      const r = recipe(id);
      store.recipes = store.recipes.filter((x) => x !== r);
      // The cook records stay, without the link to the recipe.
      for (const c of store.cooks) if (c.recipeId === id) c.recipeId = null;
      return [204, null];
    }],
    ["GET", /^\/api\/recipes\/([^/]+)\/cooks$/, ([id]) => [200, { cooks: cooksOf(recipe(id).id) }]],
    ["POST", /^\/api\/recipes\/([^/]+)\/cooks$/, ([id], _, body) => {
      const r = recipe(id);
      const cook: Cook = { id: newId(), recipeId: r.id, title: r.title, cookedOn: date(body.cookedOn), note: text(body.note, "メモ", NOTE_MAX), source: "web", recordedAt: stamp() };
      store.cooks.push(cook);
      return [201, cook];
    }],
    ["DELETE", /^\/api\/cooks\/([^/]+)$/, ([id]) => {
      if (!store.cooks.some((c) => c.id === id)) throw notFound("作った記録");
      store.cooks = store.cooks.filter((c) => c.id !== id);
      return [204, null];
    }],
    ["GET", /^\/api\/books$/, () => {
      const books: Book[] = [...store.books]
        .sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0))
        .map((b) => ({ id: b.id, title: b.title, recipeCount: store.recipes.filter((r) => r.bookId === b.id).length }));
      return [200, { books }];
    }],
    ["PATCH", /^\/api\/books\/([^/]+)$/, ([id], _, body) => {
      const book = store.books.find((b) => b.id === id);
      if (!book) throw notFound("本");
      const title = required(body.title, "本の名前", TITLE_MAX);
      if (store.books.some((b) => b.title === title && b.id !== id)) throw invalid(`「${title}」という本はもうあります`);
      book.title = title;
      return [204, null];
    }],
    ["DELETE", /^\/api\/books\/([^/]+)$/, ([id]) => {
      if (!store.books.some((b) => b.id === id)) throw notFound("本");
      store.books = store.books.filter((b) => b.id !== id);
      // Its recipes stay, without the book or the page.
      for (const r of store.recipes) if (r.bookId === id) Object.assign(r, { bookId: null, page: null });
      return [204, null];
    }],
    ["GET", /^\/api\/tags$/, () => {
      const counts = new Map<string, number>();
      for (const r of store.recipes) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
      const tags: Tag[] = [...counts].map(([tag, recipeCount]) => ({ tag, recipeCount })).sort((a, b) => b.recipeCount - a.recipeCount || (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
      return [200, { tags }];
    }],

    // What needs a real server.
    ["POST", /^\/api\/invites$/, () => { throw new Refused(403, CANNOT.invite); }],
    ["GET", /^\/api\/invites\/[^/]+$/, () => { throw new Refused(403, CANNOT.invite); }],
    ["POST", /^\/api\/(invites\/[^/]+\/options|join\/finish)$/, () => { throw new Refused(403, CANNOT.invite); }],
    ["POST", /^\/api\/(login|setup|passkeys)\/(options|finish)$/, () => { throw new Refused(403, CANNOT.passkey); }],
    ["DELETE", /^\/api\/passkeys\/[^/]+$/, () => { throw new Refused(403, CANNOT.passkey); }],
    ["DELETE", /^\/api\/connections\/[^/]+$/, () => { throw new Refused(403, CANNOT.assistant); }],
    ["GET", /^\/api\/oauth\/authorization$/, () => { throw new Refused(403, CANNOT.assistant); }],
    ["POST", /^\/api\/oauth\/authorize$/, () => { throw new Refused(403, CANNOT.assistant); }],
  ];

  // Answers a call as fetch would: a Response, errors as { error } with their status.
  function respond(method: string, path: string, body?: unknown): Response {
    const url = new URL(path, "https://demo.invalid");
    const input = body === undefined ? {} : (JSON.parse(JSON.stringify(body)) as Record<string, unknown>);
    try {
      for (const [m, pattern, handle] of routes) {
        const match = pattern.exec(url.pathname);
        if (m !== method || !match) continue;
        const [status, data] = handle(match.slice(1).map(decodeURIComponent), url.searchParams, input);
        // A copy, so that what the page keeps is never the store itself.
        return json(status, data === null ? null : JSON.parse(JSON.stringify(data)));
      }
      return json(404, { error: "見つかりません" });
    } catch (e) {
      if (e instanceof Refused) return json(e.status, { error: e.message });
      throw e;
    }
  }

  return { respond };
}

// A made-up household of four in an Edo row house: what is to buy, what is in the fridge, and the
// tofu dishes they cook, last cooked some days before the day the demo is opened.
function seed(now: Date, newId: () => string): Store {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const items: Item[] = [];
  const add = (list: List, status: Status, name: string, note: string | null, minutesAgo: number) =>
    items.push({ id: newId(), list, status, name, note, createdAt: ago(minutesAgo), updatedAt: ago(Math.min(minutesAgo, 30)) });

  add("shopping", "bought", "牛乳", null, 4320);
  add("shopping", "bought", "長ねぎ", null, 4000);
  add("shopping", "to_buy", "食パン", null, 2900);
  add("shopping", "to_buy", "鶏もも肉", "2枚", 1500);
  add("shopping", "to_buy", "しらたき", null, 1400);
  add("shopping", "to_buy", "ヨーグルト", "プレーン", 700);
  add("shopping", "to_buy", "白菜", "1/4 カットでいい", 90);

  add("fridge", "in_stock", "卵", "あと4個", 10000);
  add("fridge", "in_stock", "豆腐", null, 9000);
  add("fridge", "in_stock", "にんじん", null, 8800);
  add("fridge", "in_stock", "玉ねぎ", null, 8700);
  add("fridge", "in_stock", "じゃがいも", null, 8600);
  add("fridge", "in_stock", "豚こま切れ肉", "冷凍", 8000);
  add("fridge", "in_stock", "味噌", null, 7000);
  add("fridge", "in_stock", "ほうれん草", null, 3000);
  add("fridge", "used_up", "バター", null, 12000);

  // Every dish from 『豆腐百珍』 (1782), a hundred tofu dishes ranked in six grades: the grade is
  // a tag, and the "page" the book's own number for the dish, 第一 to 第百.
  const book: StoredBook = { id: newId(), title: "豆腐百珍", createdAt: ago(60 * 24 * 200) };
  const recipes: StoredRecipe[] = [];
  const cooks: Cook[] = [];
  // Listed most recently changed first, so the last one added here comes first.
  const dish = (title: string, number: string, tags: string[], body: string, cookedDaysAgo: [number, string?][]) => {
    const t = ago(60 * 24 * (90 - recipes.length * 10));
    const r: StoredRecipe = { id: newId(), title, url: null, bookId: book.id, page: `第${number}`, tags, body, createdAt: t, updatedAt: t };
    recipes.push(r);
    for (const [days, note] of [...cookedDaysAgo].reverse()) {
      cooks.push({ id: newId(), recipeId: r.id, title, cookedOn: dayBefore(now, days), note: note ?? null, source: "web", recordedAt: ago(60 * 24 * days) });
    }
  };

  dish("玲瓏豆腐", "五十八", ["奇品", "夏"], "夏に作ってみたい。豆腐を寒天で寄せて冷やす。", []);
  dish("雷豆腐", "十", ["尋常品", "酒の肴", "時短"], "豆腐を手で崩して、ごま油を熱した鍋で炒る。バリバリ鳴るのが名前の由来らしい。\nしょうゆで味をつけて、大根おろしとねぎ。", [[13], [40]]);
  dish("木の芽田楽", "一", ["尋常品", "田楽", "春"], "豆腐 1丁（水切りする）\n白味噌 大さじ3\n砂糖・みりん 各大さじ1\n木の芽 10枚\n\n木の芽をすって味噌と合わせ、焼いた豆腐に塗ってあぶる。", [[9]]);
  dish("湯やっこ", "九十七", ["絶品", "冬"], "豆腐を大きめに切って、だしで温めるだけ。煮立たせない。\nしょうゆ、ねぎ、かつお節。", [[1, "これが絶品の部とは"], [8]]);
  dish("やっこ豆腐", "三十四", ["通品", "夏", "時短"], "よく冷やして四角に切る。しょうが、ねぎ、しょうゆ。", [[5], [12], [26]]);
  dish("炒り豆腐", "八十五", ["妙品", "卵", "作り置き"], "豆腐 1丁\nにんじん 1/3本\n干ししいたけ 2枚\nねぎ 1/2本\n卵 1個\nしょうゆ・砂糖 各大さじ1\n\n豆腐を崩して水気を飛ばしてから、具と炒り煮にし、溶き卵でとじる。", [[3], [20]]);
  dish("ふわふわ豆腐", "二十一", ["尋常品", "卵", "時短"], "豆腐と卵を同じくらいの量で混ぜて、煮立てただしに流す。ふわっと固まったら火を止めて、胡椒をふる。", [[2], [16, "胡椒を多めに"]]);

  return { items, recipes, books: [book], cooks };
}

// The one the demo build uses, for as long as the page stays open.
let server: ReturnType<typeof createServer> | undefined;
export const respond = (method: string, path: string, body?: unknown) => (server ??= createServer()).respond(method, path, body);
