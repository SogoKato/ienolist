import { createHash, randomBytes } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";

// One household's story, in order, in a real browser: the first person sets up, uses the lists,
// signs out and in with the passkey, invites a family member, and connects an assistant.
test.describe.configure({ mode: "serial" });

// A browser profile with a software passkey in it (Chrome's virtual authenticator).
async function person(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  return { context, page };
}

// A finger dragging down from the top of the page and letting go. The session is left open:
// detaching it also took the page's virtual passkey away.
async function pullDown(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: 200, y }] });
  await touch("touchStart", 200);
  for (let y = 220; y <= 400; y += 20) await touch("touchMove", y);
  await touch("touchEnd");
}

let aki: Page;
let ben: Page;
let inviteUrl = "";

const addItem = async (page: Page, placeholder: string, name: string) => {
  await page.getByLabel(placeholder).fill(name);
  await page.getByRole("button", { name: "追加", exact: true }).click();
};

test("the first visitor is sent to set the app up, and ends up signed in with a passkey", async ({ browser }) => {
  ({ page: aki } = await person(browser));
  await aki.goto("/");
  await expect(aki).toHaveURL(/\/setup$/);
  await aki.getByLabel("あなたの名前").fill("Aki");
  await aki.getByLabel("家の名前").fill("我が家");
  await aki.getByRole("button", { name: "パスキーを作って始める" }).click();
  await expect(aki.getByRole("heading", { name: "我が家", exact: true })).toBeVisible();
  await expect(aki).toHaveURL(/\/$/);
});

test("the lists start with what to do first, and the invite link is made right there", async () => {
  const welcome = aki.getByRole("region", { name: "はじめに" });
  await expect(welcome.getByText("家のリストができました。セットアップを続けましょう。")).toBeVisible();
  // On a computer there is no home screen to add the app to, so that step is left out.
  await expect(welcome.getByText("あと 2 つ")).toBeVisible();
  await expect(welcome.getByRole("button", { name: /ホーム画面に追加する/ })).toHaveCount(0);
  await expect(aki.getByText("買うものを入れておくと、家族みんなが見られます。")).toBeVisible();

  await welcome.getByRole("button", { name: /家族を招待する/ }).click();
  await welcome.getByRole("button", { name: "招待リンクを作る" }).click();
  await expect(welcome.getByLabel("招待リンク")).toHaveValue(/\/join\/[A-Za-z0-9_-]+$/);
  await expect(welcome.getByText(/まで、1 回だけ使えます。/)).toBeVisible();
});

test("the help opens at the part for the page it was opened from, and closes back there", async () => {
  // From the empty fridge, by its link: how the lists work comes first and open.
  await aki.getByRole("tab", { name: /冷蔵庫/ }).click();
  await aki.getByRole("link", { name: "使い方を見る ›" }).click();
  await expect(aki).toHaveURL(/\/help$/);
  await expect(aki.getByRole("button", { name: "リストの使い方" })).toHaveAttribute("aria-expanded", "true");
  await expect(aki.getByRole("img", { name: /^買い物でチェックすると/ })).toBeVisible();
  await expect(aki.getByText("「買ったものを冷蔵庫に入れて」")).toBeVisible();
  await expect(aki.getByRole("button", { name: "レシピの使い方" })).toHaveAttribute("aria-expanded", "false");
  // On a computer there is no home screen to add the app to.
  await expect(aki.getByRole("button", { name: "ホーム画面に追加する" })).toHaveCount(0);
  await aki.getByRole("link", { name: "使い方を閉じる" }).click();
  await expect(aki).toHaveURL(/\/\?list=fridge$/);

  // From the recipes, by the ?: how the recipes work, and what to ask, with a way on to connecting.
  await aki.getByRole("tab", { name: "レシピ" }).click();
  await aki.getByRole("link", { name: "使い方", exact: true }).click();
  await expect(aki.getByRole("button", { name: "レシピの使い方" })).toHaveAttribute("aria-expanded", "true");
  await expect(aki.getByRole("button", { name: "リストの使い方" })).toHaveAttribute("aria-expanded", "false");
  // The page it leads to starts at its top, however far down the help was; back on the help, it
  // is where it was left.
  await aki.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const down = await aki.evaluate(() => window.scrollY);
  expect(down).toBeGreaterThan(0);
  await aki.getByRole("link", { name: "ほかの例文、接続方法を見る ›" }).click();
  await expect(aki.getByRole("heading", { name: "こんなふうに頼めます" })).toBeVisible();
  expect(await aki.evaluate(() => window.scrollY)).toBe(0);
  await aki.goBack();
  await expect.poll(() => aki.evaluate(() => window.scrollY)).toBe(down);
  await aki.getByRole("link", { name: "使い方を閉じる" }).click();
  await expect(aki).toHaveURL(/\/recipes$/);

  // From the settings, everything starts closed.
  await aki.getByRole("link", { name: "設定" }).click();
  await aki.getByRole("link", { name: "使い方", exact: true }).click();
  await expect(aki.getByRole("button", { name: "リストの使い方" })).toHaveAttribute("aria-expanded", "false");
  await expect(aki.getByRole("button", { name: "レシピの使い方" })).toHaveAttribute("aria-expanded", "false");
  await aki.getByRole("button", { name: "困ったとき" }).click();
  await expect(aki.getByText("http://localhost:18787", { exact: true })).toBeVisible();
  await aki.getByRole("link", { name: "使い方を閉じる" }).click();
  await expect(aki.getByRole("heading", { name: "パスキー" })).toBeVisible();
  await aki.getByRole("link", { name: "設定を閉じる" }).click();
  await aki.getByRole("tab", { name: /買い物/ }).click();
  await expect(aki).toHaveURL(/\/$/);
});

test("items can be added, ticked off and moved to the fridge, and they stay after a reload", async () => {
  await addItem(aki, "買うものを追加", "牛乳");
  await addItem(aki, "買うものを追加", "卵");
  await expect(aki.getByText("牛乳")).toBeVisible();
  // Before anything is ticked, the ticked part already says where ticked ones go, its button off.
  const slot = aki.getByRole("region", { name: "買った" }).getByText("チェックしたものは、ここにたまります");
  await expect(slot).toBeVisible();
  await expect(aki.getByRole("button", { name: "まとめて冷蔵庫へ移す" })).toBeDisabled();
  await aki.getByLabel("牛乳 を買った").check();
  await expect(aki.getByRole("region", { name: "買った" }).getByText("牛乳")).toBeVisible();
  await expect(slot).toHaveCount(0);

  await aki.reload();
  await expect(aki.getByRole("region", { name: "買った" }).getByText("牛乳")).toBeVisible();
  await expect(aki.getByLabel("卵 を買った")).not.toBeChecked();

  await aki.getByRole("button", { name: "まとめて冷蔵庫へ移す" }).click();
  await expect(slot).toBeVisible();
  await aki.getByRole("tab", { name: /冷蔵庫/ }).click();
  await expect(aki.getByLabel("牛乳 を使い切った")).toBeVisible();
  await expect(aki.getByLabel("卵 を使い切った")).toHaveCount(0);
});

test("an item can be edited, moved back with the ticked ones and deleted", async () => {
  await addItem(aki, "冷蔵庫にあるものを追加", "ヨーグルト");
  await aki.getByRole("button", { name: "ヨーグルト を編集" }).click();
  await aki.getByLabel("メモ").fill("プレーン");
  await aki.getByRole("button", { name: "保存" }).click();
  await expect(aki.getByText("プレーン")).toBeVisible();

  await aki.getByLabel("ヨーグルト を使い切った").check();
  await expect(aki.getByRole("region", { name: "使い切った" }).getByText("ヨーグルト")).toBeVisible();
  await aki.getByRole("button", { name: "まとめて買い物リストへ移す" }).click();
  await expect(aki.getByLabel("ヨーグルト を使い切った")).toHaveCount(0);
  await aki.getByRole("tab", { name: /買い物/ }).click();
  await expect(aki.getByLabel("ヨーグルト を買った")).not.toBeChecked();

  await aki.getByRole("button", { name: "ヨーグルト を削除" }).click();
  await expect(aki.getByLabel("ヨーグルト を買った")).toHaveCount(0);
});

test("one item moves alone from its row, the ticked ones go together from the menu, and either can be undone", async () => {
  const notice = aki.getByRole("status");
  await addItem(aki, "買うものを追加", "豆腐");
  await addItem(aki, "買うものを追加", "洗剤");
  await addItem(aki, "買うものを追加", "納豆");

  // Straight to the fridge from its row, without ticking it; undone, it is back as it was.
  await aki.getByRole("button", { name: "豆腐 を冷蔵庫へ移す" }).click();
  await expect(notice).toHaveText("「豆腐」を冷蔵庫へ移しました元に戻す");
  await expect(aki.getByLabel("豆腐 を買った")).toHaveCount(0);
  await aki.getByRole("button", { name: "元に戻す" }).click();
  await expect(aki.getByLabel("豆腐 を買った")).not.toBeChecked();
  await expect(notice).toHaveText("");

  // The ticked ones are deleted together from the menu under ▾, and come back when undone.
  await aki.getByLabel("洗剤 を買った").check();
  await aki.getByLabel("納豆 を買った").check();
  const done = aki.getByRole("region", { name: "買った" });
  await done.getByRole("button", { name: "「買った」のほかの操作" }).click();
  await done.getByRole("menuitem", { name: "まとめて削除" }).click();
  await expect(notice).toHaveText("2 件を削除しました元に戻す");
  await expect(done.getByRole("checkbox")).toHaveCount(0);
  await aki.getByRole("button", { name: "元に戻す" }).click();
  await expect(done.getByLabel("洗剤 を買った")).toBeChecked();
  await expect(done.getByLabel("納豆 を買った")).toBeChecked();

  // A delete waits while it can be undone, and goes as soon as something else is done.
  await aki.getByRole("button", { name: "洗剤 を削除" }).click();
  await expect(aki.getByLabel("洗剤 を買った")).toHaveCount(0);
  const deleted = aki.waitForResponse((r) => r.url().endsWith("/api/items/delete") && r.status() === 204);
  await aki.getByRole("button", { name: "納豆 を冷蔵庫へ移す" }).click();
  await deleted;
  await aki.reload();
  await expect(aki.getByLabel("豆腐 を買った")).toBeVisible();
  await expect(aki.getByLabel("洗剤 を買った")).toHaveCount(0);
  await expect(aki.getByLabel("納豆 を買った")).toHaveCount(0);
  await aki.getByRole("tab", { name: /冷蔵庫/ }).click();
  await expect(aki.getByLabel("納豆 を使い切った")).not.toBeChecked();
  await aki.getByRole("tab", { name: /買い物/ }).click();
});

test("signing out and back in with the passkey brings the lists back", async () => {
  await aki.getByRole("link", { name: "設定" }).click();
  await expect(aki.getByRole("heading", { name: "パスキー" })).toBeVisible();
  await expect(aki.getByText(/^家のリスト v\d+\.\d+\.\d+$/)).toBeVisible();
  await aki.getByRole("button", { name: "ログアウト" }).click();
  await expect(aki).toHaveURL(/\/login$/);

  // A page that needs sign-in sends people to the login, and back afterwards.
  await aki.goto("/settings");
  await expect(aki).toHaveURL(/\/login\?next=%2Fsettings$/);
  await aki.getByRole("button", { name: "パスキーでログイン" }).click();
  await expect(aki).toHaveURL(/\/settings$/);
  // The settings keep the top, with the gear lit instead of a tab. Opened by their address, not
  // the gear, the gear closes them to the shopping list.
  await expect(aki.getByRole("tab", { selected: true })).toHaveCount(0);
  await aki.getByRole("link", { name: "設定を閉じる" }).click();
  await expect(aki).toHaveURL(/\/$/);
  await aki.getByRole("tab", { name: /冷蔵庫/ }).click();
  await expect(aki).toHaveURL(/\/\?list=fridge$/);
  await expect(aki.getByText("牛乳")).toBeVisible();
});

test("an invited family member joins on their own device and sees the same lists", async ({ browser }) => {
  await aki.getByRole("link", { name: "設定" }).click();
  await aki.getByRole("button", { name: "家族を招待するリンクを作る" }).click();
  inviteUrl = await aki.getByLabel("招待リンク").inputValue();
  expect(inviteUrl).toMatch(/\/join\/[A-Za-z0-9_-]+$/);

  ({ page: ben } = await person(browser));
  await ben.goto(inviteUrl);
  await expect(ben.getByRole("heading", { name: "我が家に参加する" })).toBeVisible();
  await ben.getByLabel("あなたの名前").fill("Ben");
  await ben.getByRole("button", { name: "パスキーを作って参加する" }).click();
  await expect(ben.getByRole("heading", { name: "我が家", exact: true })).toBeVisible();

  // Ben's はじめに card says what the tabs are for. Closed, it is closed for good.
  const welcome = ben.getByRole("region", { name: "はじめに" });
  await expect(welcome.getByText("Benさん、我が家のリストへようこそ。")).toBeVisible();
  await expect(welcome.getByText("あと 1 つ")).toBeVisible();
  await welcome.getByRole("button", { name: "はじめにを閉じる" }).click();
  await expect(welcome).toHaveCount(0);
  expect((await (await ben.request.get("/api/onboarding")).json()).dismissed).toBe(true);

  await ben.getByRole("tab", { name: /冷蔵庫/ }).click();
  await expect(ben.getByText("牛乳")).toBeVisible();

  // The link works once.
  await ben.goto(inviteUrl);
  await expect(ben.getByRole("heading", { name: "招待リンクが無効です" })).toBeVisible();

  await aki.reload();
  await expect(aki.getByText("Ben")).toBeVisible();
  await expect(aki.getByRole("button", { name: "パスキー再登録のリンク" })).toHaveCount(1);
});

test("a change made on one device shows on the other after a tap on the current tab or a pull", async () => {
  // The gear again closes the settings, back to the page it opened them from, even after the
  // reload above.
  await aki.getByRole("link", { name: "設定を閉じる" }).click();
  await expect(aki).toHaveURL(/\/\?list=fridge$/);
  // Ben has joined, so Aki's card has the family step done.
  await expect(aki.getByRole("region", { name: "はじめに" }).getByText("家族が参加しました")).toBeVisible();
  await aki.getByRole("tab", { name: /買い物/ }).click();
  await expect(aki.getByText("読み込み中…")).toHaveCount(0);
  await ben.goto("/");
  await ben.getByRole("tab", { name: /買い物/ }).click();
  await addItem(ben, "買うものを追加", "パン");
  await expect(aki.getByText("パン")).toHaveCount(0);
  await aki.getByRole("tab", { name: /買い物/ }).click();
  await expect(aki.getByText("パン")).toBeVisible();
  await expect(aki).toHaveURL(/\/$/);

  await addItem(ben, "買うものを追加", "バター");
  await pullDown(aki);
  await expect(aki.getByText("バター")).toBeVisible();
});

test("a recipe is added with a link and notes, found by an ingredient, cooked today, and edited", async () => {
  await aki.goto("/");
  await aki.getByRole("tab", { name: "レシピ" }).click();
  await expect(aki).toHaveURL(/\/recipes$/);
  await expect(aki.getByText("作りたい料理の URL や、本の名前を残せます。")).toBeVisible();

  await aki.getByRole("link", { name: "追加", exact: true }).click();
  await expect(aki.getByText(/「このレシピを登録して」と頼むと、ここに入れてくれます。/)).toBeVisible();
  await aki.getByLabel("料理名").fill("チキンカレー");
  await aki.getByLabel("レシピの URL（任意）").fill("https://example.com/curry");
  await aki.getByLabel(/^メモ/).fill("鶏もも肉 300g\n玉ねぎ 2個\nルーは半分");
  await aki.getByRole("button", { name: "追加", exact: true }).click();

  await expect(aki.getByRole("heading", { name: "チキンカレー" })).toBeVisible();
  await expect(aki.getByRole("link", { name: /example\.com で開く/ })).toHaveAttribute("href", "https://example.com/curry");
  await expect(aki.getByText("ルーは半分")).toBeVisible();
  await expect(aki.getByRole("region", { name: "作った記録" }).getByText(/作った日に「作った」を押すと、ここに残ります。/)).toBeVisible();
  await aki.getByLabel("作った記録のひとこと").fill("辛口にした");
  await aki.getByRole("button", { name: "作った", exact: true }).click();
  const today = new Date();
  await expect(aki.getByRole("region", { name: "作った記録" }).getByText(`${today.getMonth() + 1}/${today.getDate()}`)).toBeVisible();
  await expect(aki.getByRole("region", { name: "作った記録" }).getByText("辛口にした")).toBeVisible();

  await aki.getByRole("button", { name: "編集" }).click();
  await aki.getByLabel("料理名").fill("バターチキンカレー");
  await aki.getByRole("button", { name: "保存" }).click();
  await expect(aki.getByRole("heading", { name: "バターチキンカレー" })).toBeVisible();

  // On a recipe its tab is lit, and goes up to the list.
  await expect(aki.getByRole("tab", { name: "レシピ" })).toHaveAttribute("aria-selected", "true");
  await aki.getByRole("tab", { name: "レシピ" }).click();
  await aki.getByLabel("レシピを探す").fill("玉ねぎ");
  await expect(aki.getByRole("link", { name: /バターチキンカレー.*1回/ })).toBeVisible();
  await aki.getByLabel("レシピを探す").fill("豚肉");
  await expect(aki.getByText("見つかりませんでした。")).toBeVisible();

  // The list tabs still work from here, and keep their place in the address.
  await aki.getByRole("tab", { name: /冷蔵庫/ }).click();
  await expect(aki).toHaveURL(/\/\?list=fridge$/);
  await expect(aki.getByText("牛乳")).toBeVisible();
  await aki.reload();
  await expect(aki.getByRole("tab", { name: /冷蔵庫/ })).toHaveAttribute("aria-selected", "true");
});

test("recipes from a book carry its page and tags, and the collection filters by tag and book", async () => {
  await aki.goto("/recipes/new");
  await aki.getByLabel("料理名").fill("唐揚げ");
  await aki.getByLabel("本・冊子（任意）").fill("茅乃舎 レシピ冊子");
  await aki.getByLabel("ページ").fill("12");
  await aki.getByLabel(/^タグ/).fill("主菜 揚げ物");
  await aki.getByRole("button", { name: "追加", exact: true }).click();
  await expect(aki.getByRole("heading", { name: "唐揚げ" })).toBeVisible();
  await expect(aki.getByText("p.12")).toBeVisible();

  // The second one reuses the book and a tag by picking them, not by retyping.
  await aki.goto("/recipes/new");
  await aki.getByLabel("料理名").fill("ラタトゥイユ");
  await aki.getByLabel("本・冊子（任意）").fill("茅乃舎 レシピ冊子");
  await aki.getByRole("group", { name: "使っているタグ" }).getByRole("button", { name: "主菜" }).click();
  await expect(aki.getByLabel(/^タグ/)).toHaveValue("主菜");
  await aki.getByRole("group", { name: "使っているタグ" }).getByRole("button", { name: "主菜" }).click();
  await aki.getByLabel(/^タグ/).fill("副菜、作り置き");
  await aki.getByRole("button", { name: "追加", exact: true }).click();
  await expect(aki.getByRole("heading", { name: "ラタトゥイユ" })).toBeVisible();

  // A tag on the recipe leads to the collection filtered by it.
  await aki.getByRole("link", { name: "作り置き" }).click();
  await expect(aki).toHaveURL(/\/recipes\?tag=/);
  const list = aki.getByRole("list").filter({ has: aki.getByRole("link") });
  await expect(list.getByRole("link")).toHaveCount(1);
  await expect(list.getByRole("link", { name: /ラタトゥイユ/ })).toBeVisible();

  const tags = aki.getByRole("group", { name: "タグで絞る" });
  await tags.getByRole("button", { name: "作り置き" }).click();
  await expect(list.getByRole("link")).toHaveCount(3);
  await aki.getByLabel("本で絞る").selectOption({ label: "茅乃舎 レシピ冊子（2）" });
  await expect(list.getByRole("link")).toHaveCount(2);
  await tags.getByRole("button", { name: "主菜" }).click();
  await expect(list.getByRole("link")).toHaveCount(1);
  await expect(list.getByRole("link", { name: /唐揚げ.*『茅乃舎 レシピ冊子』 p\.12/ })).toBeVisible();
  await aki.reload();
  await expect(tags.getByRole("button", { name: "主菜" })).toHaveAttribute("aria-pressed", "true");
  await expect(list.getByRole("link")).toHaveCount(1);

  // Another tab and back opens the recipe left open; its tab from there is the list as filtered.
  await list.getByRole("link", { name: /唐揚げ/ }).click();
  await expect(aki.getByRole("heading", { name: "唐揚げ" })).toBeVisible();
  await aki.getByRole("tab", { name: /買い物/ }).click();
  await expect(aki).toHaveURL(/\/$/);
  await aki.getByRole("tab", { name: "レシピ" }).click();
  await expect(aki.getByRole("heading", { name: "唐揚げ" })).toBeVisible();
  await aki.getByRole("tab", { name: "レシピ" }).click();
  await expect(tags.getByRole("button", { name: "主菜" })).toHaveAttribute("aria-pressed", "true");
  await expect(list.getByRole("link")).toHaveCount(1);
});

test.describe("connecting an assistant", () => {
  const redirect = "https://claude.ai/api/mcp/auth_callback";
  let clientId = "";
  let accessToken = "";

  async function authorizeUrl(page: Page, state: string) {
    const registered = await page.request.post("/oauth/register", { data: { client_name: "E2E アシスタント", redirect_uris: [redirect] } });
    clientId = (await registered.json()).client_id;
    const verifier = randomBytes(32).toString("base64url");
    const query = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirect,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      state,
    });
    return { verifier, url: `/oauth/authorize?${query}` };
  }

  test("a signed-out person signs in, sees who is asking and where they go back to, and allows", async () => {
    // Claude's browser comes back to its own site; stand in for that site.
    await aki.route("https://claude.ai/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "callback" }));
    await aki.goto("/settings");
    await aki.getByRole("button", { name: "ログアウト" }).click();
    await expect(aki).toHaveURL(/\/login$/);

    const { verifier, url } = await authorizeUrl(aki, "state-1");
    await aki.goto(url);
    await expect(aki).toHaveURL(/\/login\?next=%2Fauthorize/);
    await aki.getByRole("button", { name: "パスキーでログイン" }).click();

    await expect(aki.getByRole("heading", { name: "接続を許可しますか？" })).toBeVisible();
    await expect(aki.getByText("E2E アシスタント")).toBeVisible();
    await expect(aki.getByText("claude.ai")).toBeVisible();
    // The person chooses how much it may do; reading and changing is the default. Reading is all this test needs.
    await expect(aki.getByRole("radio", { name: /閲覧と編集/ })).toBeChecked();
    await aki.getByRole("radio", { name: /閲覧のみ/ }).check();
    await aki.getByRole("button", { name: "許可する" }).click();

    await aki.waitForURL((url) => url.origin === "https://claude.ai");
    const back = new URL(aki.url());
    expect(back.searchParams.get("state")).toBe("state-1");
    expect(back.searchParams.get("iss")).toBe("http://localhost:18787");

    // The assistant trades the code for a token and uses the household's lists.
    const token = await aki.request.post("/oauth/token", {
      form: { grant_type: "authorization_code", code: back.searchParams.get("code")!, code_verifier: verifier, client_id: clientId, redirect_uri: redirect },
    });
    expect(token.status()).toBe(200);
    const { access_token: access } = await token.json();
    const V = "2026-07-28";
    const call = await aki.request.post("/mcp", {
      headers: { authorization: `Bearer ${access}`, "mcp-protocol-version": V, "mcp-method": "tools/call", "mcp-name": "list_items" },
      data: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "list_items", arguments: {}, _meta: { "io.modelcontextprotocol/protocolVersion": V, "io.modelcontextprotocol/clientInfo": { name: "e2e", version: "0" }, "io.modelcontextprotocol/clientCapabilities": {} } },
      },
    });
    const items = JSON.parse((await call.json()).result.content[0].text).items.map((i: { name: string }) => i.name);
    expect(items).toEqual(expect.arrayContaining(["牛乳", "卵", "パン"]));

    // And the recipes added in the app, with how often they were cooked.
    const recipes = await aki.request.post("/mcp", {
      headers: { authorization: `Bearer ${access}`, "mcp-protocol-version": V, "mcp-method": "tools/call", "mcp-name": "list_recipes" },
      data: {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "list_recipes", arguments: { query: "玉ねぎ" }, _meta: { "io.modelcontextprotocol/protocolVersion": V, "io.modelcontextprotocol/clientInfo": { name: "e2e", version: "0" }, "io.modelcontextprotocol/clientCapabilities": {} } },
      },
    });
    const found = JSON.parse((await recipes.json()).result.content[0].text).recipes;
    expect(found.map((r: { title: string; cookCount: number }) => [r.title, r.cookCount])).toEqual([["バターチキンカレー", 1]]);
    accessToken = access;

    // With the family in and an assistant connected, the はじめに card has nothing left and is gone.
    expect(await (await aki.request.get("/api/onboarding")).json()).toEqual({ dismissed: false, familyJoined: true, assistantConnected: true });
    await Promise.all([aki.waitForResponse((r) => r.url().endsWith("/api/onboarding")), aki.goto("/")]);
    await expect(aki.getByRole("region", { name: "はじめに" })).toHaveCount(0);
  });

  test("the settings lead to what assistants can do, and how to connect Claude (a filled-in link) and ChatGPT (steps in a browser)", async () => {
    await aki.goto("/settings");
    await aki.getByRole("link", { name: /Claude や ChatGPT とつなぐ/ }).click();
    await expect(aki.getByRole("heading", { name: "こんなふうに頼めます" })).toBeVisible();
    await expect(aki.getByRole("heading", { name: "うまくいかないとき" })).toBeVisible();
    await aki.getByRole("button", { name: "Claude とつなぐ" }).click();
    const link = new URL((await aki.getByRole("link", { name: "Claude の追加画面を開く" }).getAttribute("href"))!);
    expect([link.origin + link.pathname, link.searchParams.get("modal"), link.searchParams.get("connectorName"), link.searchParams.get("connectorUrl")]).toEqual([
      "https://claude.ai/customize/connectors",
      "add-custom-connector",
      "我が家",
      "http://localhost:18787/mcp",
    ]);
    await aki.getByRole("button", { name: "ChatGPT とつなぐ" }).click();
    await expect(aki.getByText("ChatGPT のアプリでは追加できません。", { exact: false })).toBeVisible();
    await expect(aki.getByLabel("接続先の URL")).toHaveText("http://localhost:18787/mcp");
    await expect(aki.getByRole("link", { name: "ChatGPT のプラグインを開く" })).toHaveAttribute("href", "https://chatgpt.com/plugins");
  });

  test("the connection is listed in the settings, and disconnecting cuts it off", async () => {
    await aki.goto("/settings");
    await expect(aki.getByText("E2E アシスタント")).toBeVisible();
    await expect(aki.getByText(/から ・ 閲覧のみ$/)).toBeVisible();
    await aki.getByRole("button", { name: "解除" }).click();
    await expect(aki.getByText("接続はありません。")).toBeVisible();

    const V = "2026-07-28";
    const call = await aki.request.post("/mcp", {
      headers: { authorization: `Bearer ${accessToken}`, "mcp-protocol-version": V, "mcp-method": "tools/list" },
      data: { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
    });
    expect(call.status()).toBe(401);
  });

  test("with a guide open, the page says so when the assistant has connected meanwhile, in another tab", async () => {
    await aki.goto("/assistants");
    await aki.getByRole("button", { name: "ChatGPT とつなぐ" }).click();
    await expect(aki.getByText("ChatGPT のアプリでは追加できません。", { exact: false })).toBeVisible();

    const tab = await aki.context().newPage();
    await tab.route("https://claude.ai/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "callback" }));
    const { verifier, url } = await authorizeUrl(tab, "state-3");
    await tab.goto(url);
    await tab.getByRole("button", { name: "許可する" }).click();
    await tab.waitForURL((url) => url.origin === "https://claude.ai");
    const code = new URL(tab.url()).searchParams.get("code")!;
    const token = await tab.request.post("/oauth/token", { form: { grant_type: "authorization_code", code, code_verifier: verifier, client_id: clientId, redirect_uri: redirect } });
    expect(token.status()).toBe(200);
    await tab.close();

    await expect(aki.getByText("接続できました！")).toBeVisible({ timeout: 10_000 });
    await expect(aki.getByText("のリストを閲覧と編集で使えるようになりました。", { exact: false })).toBeVisible();
    await expect(aki.getByText("「我が家の冷蔵庫に何がある？」")).toBeVisible();
    await expect(aki.getByText("ChatGPT のアプリでは追加できません。", { exact: false })).toBeHidden();
  });

  test("saying no sends the assistant back with access_denied", async () => {
    const { url } = await authorizeUrl(aki, "state-2");
    await aki.goto(url);
    await aki.getByRole("button", { name: "許可しない" }).click();
    await aki.waitForURL((url) => url.origin === "https://claude.ai");
    const back = new URL(aki.url());
    expect(back.searchParams.get("error")).toBe("access_denied");
    expect(back.searchParams.get("state")).toBe("state-2");
    expect(back.searchParams.get("code")).toBeNull();
  });

  test("a request for an unknown client is refused with a message, not redirected", async () => {
    await aki.goto(`/authorize?client_id=nobody&redirect_uri=${encodeURIComponent(redirect)}&response_type=code`);
    await expect(aki.getByRole("heading", { name: "接続できません" })).toBeVisible();
    await expect(aki.getByText("Unknown client.")).toBeVisible();
  });
});

test("the app can be installed: manifest, icons and service worker are in place", async () => {
  await aki.goto("/");
  const manifest = await (await aki.request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ display: "standalone", start_url: "/" });
  for (const icon of manifest.icons) expect((await aki.request.get(icon.src)).status()).toBe(200);
  const registered = await aki.evaluate(async () => (await navigator.serviceWorker.ready).active?.state);
  expect(registered).toBe("activated");
});
