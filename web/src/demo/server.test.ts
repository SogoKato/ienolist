import assert from "node:assert/strict";
import { test } from "node:test";
import type { Item, Recipe } from "../api.ts";
import { createServer } from "./server.ts";

// Calls the demo's server the way request() does, and reads the answer.
function client(now = () => new Date(2027, 0, 10, 19, 0)) {
  const { respond } = createServer(now);
  return async (method: string, path: string, body?: unknown) => {
    const response = respond(method, path, body);
    return { status: response.status, data: response.status === 204 ? null : await response.json() };
  };
}

test("the demo opens signed in to a made-up household, its dishes cooked days before the day it is opened", async () => {
  const call = client();
  assert.equal((await call("GET", "/api/me")).data.household.name, "たぬき長屋");
  const { items } = (await call("GET", "/api/items")).data as { items: Item[] };
  assert.deepEqual(
    items.filter((i) => i.list === "shopping" && i.status === "bought").map((i) => i.name),
    ["牛乳", "長ねぎ"],
  );
  const { recipes } = (await call("GET", "/api/recipes")).data as { recipes: Recipe[] };
  assert.ok(recipes.every((r) => r.book?.title === "豆腐百珍"));
  assert.equal(recipes[0].title, "ふわふわ豆腐");
  assert.equal(recipes[0].page, "第二十一");
  assert.equal(recipes[0].lastCookedOn, "2027-01-08");
  assert.equal(recipes[0].body, undefined, "the list leaves the text out, as the real one does");
});

test("items are added, ticked, moved and put back as the real server does", async () => {
  const call = client();
  const added = await call("POST", "/api/items", { list: "shopping", name: " バナナ " });
  assert.equal(added.status, 201);
  assert.equal(added.data.name, "バナナ");
  assert.equal(added.data.status, "to_buy");
  assert.equal((await call("PATCH", `/api/items/${added.data.id}`, { status: "bought" })).data.status, "bought");

  const moved = await call("POST", "/api/items/move", { ids: [added.data.id], to: "fridge" });
  assert.equal(moved.data.items[0].status, "in_stock");
  assert.equal((await call("POST", "/api/items/move", { ids: [added.data.id], to: "fridge" })).status, 400);
  const back = await call("POST", "/api/items/move", { ids: [added.data.id], to: "shopping", status: "bought" });
  assert.equal(back.data.items[0].status, "bought");

  assert.equal((await call("POST", "/api/items/delete", { ids: [added.data.id] })).status, 204);
  assert.equal((await call("GET", `/api/items/${added.data.id}`)).status, 404);
  assert.equal((await call("POST", "/api/items", { list: "shopping", name: "  " })).status, 400);
});

test("recipes are found by tag and words, and a cook record counts", async () => {
  const call = client();
  const titles = async (query: string) => ((await call("GET", `/api/recipes?${query}`)).data.recipes as Recipe[]).map((r) => r.title);
  assert.deepEqual(await titles("tag=卵&tag=時短"), ["ふわふわ豆腐"]);
  assert.deepEqual(await titles("q=寒天"), ["玲瓏豆腐"]);

  const [reirou] = (await call("GET", "/api/recipes?q=玲瓏")).data.recipes as Recipe[];
  assert.equal(reirou.cookCount, 0);
  assert.equal((await call("POST", `/api/recipes/${reirou.id}/cooks`, { cookedOn: "2027-01-10" })).status, 201);
  const after = (await call("GET", `/api/recipes/${reirou.id}`)).data as Recipe;
  assert.equal(after.cookCount, 1);
  assert.equal(after.lastCookedOn, "2027-01-10");

  const created = await call("POST", "/api/recipes", { title: "筑前煮", book: "新しい本", page: "30", tags: ["#煮物"] });
  assert.equal(created.data.book.title, "新しい本");
  assert.deepEqual(created.data.tags, ["煮物"]);
  await call("DELETE", `/api/books/${created.data.book.id}`);
  const kept = (await call("GET", `/api/recipes/${created.data.id}`)).data as Recipe;
  assert.equal(kept.book, null);
  assert.equal(kept.page, null);
});

test("invites, passkeys and assistants say the demo cannot do them", async () => {
  const call = client();
  for (const [method, path, words] of [
    ["POST", "/api/invites", "招待"],
    ["POST", "/api/passkeys/options", "パスキー"],
    ["POST", "/api/login/options", "パスキー"],
    ["POST", "/api/oauth/authorize", "Claude"],
  ]) {
    const { status, data } = await call(method, path, {});
    assert.equal(status, 403);
    assert.match(data.error, new RegExp(`デモでは.*${words}|${words}.*デモ`));
  }
});
