import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearch } from "wouter";
import { api, type Item, type List } from "../api";
import { MainTop } from "../nav";
import { describeError } from "../passkeys";
import { CartIcon, ChevronDownIcon, FridgeIcon, PencilIcon, TrashIcon } from "../icons";
import { animate } from "../motion";
import { Empty, ErrorText } from "../ui";
import { Welcome } from "../welcome";

// Per list: which statuses mean "still to do" and "done", the words for them, and where its
// items move to (and on which side that list's tab is).
const LISTS = {
  shopping: { label: "買い物", open: "to_buy", done: "bought", doneLabel: "買った", other: "fridge", side: "right", move: "冷蔵庫へ移す", moved: "冷蔵庫へ移しました", placeholder: "買うものを追加" },
  fridge: { label: "冷蔵庫", open: "in_stock", done: "used_up", doneLabel: "使い切った", other: "shopping", side: "left", move: "買い物リストへ移す", moved: "買い物リストへ移しました", placeholder: "冷蔵庫にあるものを追加" },
} as const;

const REFRESH_MS = 20_000;
// How long what was just moved or deleted can be put back, and how long the notice takes to go.
const UNDO_MS = 6_000;
const LEAVE_MS = 200;

// Said at the bottom of the page after a move or a delete, with the way to put it back: one item
// by its name, more by how many.
type Subject = { name: string } | { count: number };
type Notice = { id: number; subject: Subject; done: string; undo(): void };
const subjectOf = (items: Item[]): Subject => (items.length === 1 ? { name: items[0].name } : { count: items.length });
const without = (ids: string[]) => (current: ReadonlySet<string>) => new Set([...current].filter((id) => !ids.includes(id)));

export function Lists() {
  // The list is in the address (/ or /?list=fridge), so the tabs are plain links.
  const list: List = new URLSearchParams(useSearch()).get("list") === "fridge" ? "fridge" : "shopping";
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [leaving, setLeaving] = useState(false);
  // Under the mouse or the keyboard, the notice waits.
  const [paused, setPaused] = useState(false);
  const notices = useRef(0);
  // A delete waits while it can be undone: its items are hidden at once and deleted when the
  // notice goes, when something else is done, or when the app is put away or left.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const deleting = useRef<string[] | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await api.get<{ items: Item[] }>("/api/items")).items);
    } catch (e) {
      setError(describeError(e));
    }
  }, []);

  // Sends the waiting delete, if there is one. Its items stay hidden, so a refresh that left
  // before it cannot bring them back for a moment; if it fails they come back.
  const commit = useCallback(() => {
    const ids = deleting.current;
    if (!ids) return;
    deleting.current = null;
    api.post("/api/items/delete", { ids }, true).then(
      () => setItems((current) => current?.filter((i) => !ids.includes(i.id)) ?? null),
      (e) => {
        setError(describeError(e));
        setHidden(without(ids));
        load();
      },
    );
  }, [load]);

  // Changes made elsewhere (another phone, an assistant) show up on their own.
  useEffect(() => {
    load();
    const timer = setInterval(() => document.visibilityState === "visible" && load(), REFRESH_MS);
    const away = () => {
      commit();
      setNotice(null);
    };
    const onVisible = () => (document.visibilityState === "visible" ? load() : away());
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pagehide", away);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pagehide", away);
      commit();
    };
  }, [load, commit]);

  // Lets the notice fade away, then takes it out, unless another has taken its place meanwhile.
  function dismiss(id: number) {
    setLeaving(true);
    setTimeout(() => {
      setNotice((current) => (current?.id === id ? null : current));
      setLeaving(false);
    }, LEAVE_MS);
  }

  useEffect(() => {
    if (!notice || leaving || paused) return;
    const timer = setTimeout(() => {
      dismiss(notice.id);
      commit();
    }, UNDO_MS);
    return () => clearTimeout(timer);
  }, [notice, leaving, paused, commit]);

  const replace = (item: Item) => setItems((current) => current?.map((i) => (i.id === item.id ? item : i)) ?? null);
  const merge = (changed: Item[]) => setItems((current) => current?.map((i) => changed.find((c) => c.id === i.id) ?? i) ?? null);
  async function run(action: () => Promise<void>) {
    setError("");
    try {
      await action();
    } catch (e) {
      setError(describeError(e));
      load();
    }
  }
  // A new notice takes the last one's place, whose delete then goes.
  function tell(next: Omit<Notice, "id">) {
    commit();
    setLeaving(false);
    setPaused(false);
    setNotice({ ...next, id: ++notices.current });
  }

  // Moves at once; undone, each goes back as it was, ticked or not.
  function move(targets: Item[]) {
    const from = list;
    const { other, side, moved } = LISTS[list];
    run(async () => {
      const { items } = await api.post<{ items: Item[] }>("/api/items/move", { ids: targets.map((i) => i.id), to: other });
      animate(() => merge(items), { way: "leave", side });
      tell({
        subject: subjectOf(targets),
        done: moved,
        undo: () =>
          run(async () => {
            for (const status of new Set(targets.map((i) => i.status))) {
              const ids = targets.filter((i) => i.status === status).map((i) => i.id);
              const { items } = await api.post<{ items: Item[] }>("/api/items/move", { ids, to: from, status });
              animate(() => merge(items), { way: "come", side });
            }
          }),
      });
    });
  }

  function remove(targets: Item[]) {
    const ids = targets.map((i) => i.id);
    tell({
      subject: subjectOf(targets),
      done: "削除しました",
      undo: () => {
        if (deleting.current === ids) deleting.current = null;
        animate(() => setHidden(without(ids)), { way: "come" });
      },
    });
    deleting.current = ids;
    animate(() => setHidden((current) => new Set([...current, ...ids])), { way: "leave" });
  }

  const config = LISTS[list];
  const shown = (items ?? []).filter((i) => !hidden.has(i.id));
  const mine = shown.filter((i) => i.list === list);
  const open = mine.filter((i) => i.status === config.open);
  const done = mine.filter((i) => i.status === config.done);
  const rowProps = { list, onChange: replace, onMove: (item: Item) => move([item]), onDelete: (item: Item) => remove([item]), run };

  return (
    <main className="page">
      <MainTop
        active={list}
        counts={Object.fromEntries((Object.keys(LISTS) as List[]).map((key) => [key, shown.filter((i) => i.list === key && i.status === LISTS[key].open).length]))}
        onRefresh={() => {
          setError("");
          return load();
        }}
      >
        <AddForm
          placeholder={config.placeholder}
          onAdd={(name) =>
            run(async () => {
              const created = await api.post<Item>("/api/items", { list, name });
              animate(() => setItems((current) => [...(current ?? []), created]), { way: "come" });
            })
          }
        />
      </MainTop>
      <ErrorText>{error}</ErrorText>
      <Welcome />

      {items === null && !error && <p className="muted center">読み込み中…</p>}
      {items !== null &&
        mine.length === 0 &&
        (list === "shopping" ? (
          <Empty icon={<CartIcon />} more="例：牛乳、卵、食パン">
            買うものを入れておくと、家族みんなが見られます。
          </Empty>
        ) : (
          <Empty icon={<FridgeIcon />} more="レシートの写真を Claude に送って、入れてもらうこともできます。">
            家にあるものを入れておくと、買い物中に確かめられます。
          </Empty>
        ))}

      <ul className="items">
        {open.map((item) => (
          <Row key={item.id} item={item} {...rowProps} />
        ))}
      </ul>

      {/* Once there is something on the list, the ticked part is there too. Empty, it shows where a
          ticked one goes and, with its button off, what can then be done with them, so that nobody
          has to guess whether ticking moves or deletes it. */}
      {mine.length > 0 && (
        <section aria-label={config.doneLabel}>
          <DoneBar list={list} disabled={done.length === 0} onMove={() => move(done)} onDelete={() => remove(done)} />
          {done.length > 0 ? (
            <ul className="items done">
              {done.map((item) => (
                <Row key={item.id} item={item} {...rowProps} />
              ))}
            </ul>
          ) : (
            <div className="done-slot">
              <span className="slot-check" aria-hidden="true" />
              {/* In phrases, so that on a narrow screen the line breaks between them. */}
              <span>
                <span>チェックしたものは、</span>
                <span>ここにたまります</span>
              </span>
            </div>
          )}
        </section>
      )}

      {/* Always there, so what appears in it is read out. */}
      <div className="notice-area" role="status">
        {notice && (
          <div
            key={notice.id}
            className={leaving ? "notice leaving" : "notice"}
            onPointerEnter={(event) => event.pointerType === "mouse" && setPaused(true)}
            onPointerLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            {/* In two phrases, so that a name too long for one line breaks between them, not inside a word. */}
            <span className="notice-text">
              <span>{"name" in notice.subject ? `「${notice.subject.name}」を` : `${notice.subject.count} 件を`}</span>
              <span>{notice.done}</span>
            </span>
            <button
              onClick={() => {
                dismiss(notice.id);
                notice.undo();
              }}
            >
              元に戻す
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

function AddForm({ placeholder, onAdd }: { placeholder: string; onAdd(name: string): Promise<void> }) {
  const [name, setName] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = name.trim();
    if (!value) return;
    setName("");
    await onAdd(value);
  }
  return (
    <form onSubmit={submit} className="add">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={200} />
      <button className="primary" disabled={!name.trim()}>
        追加
      </button>
    </form>
  );
}

// The heading of the ticked part, with what to do with all of it: moving, the usual end of a
// round, in one press; deleting, needed less often, in the menu under ▾. Off while nothing is ticked.
function DoneBar({ list, disabled, onMove, onDelete }: { list: List; disabled: boolean; onMove(): void; onDelete(): void }) {
  const config = LISTS[list];
  const [menu, setOpen] = useState(false);
  const open = menu && !disabled;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const elsewhere = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", elsewhere);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", elsewhere);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div className="section-bar done-bar">
      <h2>{config.doneLabel}</h2>
      <div className={["split", open && "open", disabled && "disabled"].filter(Boolean).join(" ")} ref={box}>
        <div className="split-face">
          <button className="split-main" disabled={disabled} onClick={onMove}>
            まとめて{config.move}
          </button>
          <button className="split-more" disabled={disabled} aria-label={`「${config.doneLabel}」のほかの操作`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
            <ChevronDownIcon />
          </button>
        </div>
        {open && (
          <div className="split-menu" role="menu">
            <button
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              まとめて削除
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

type RowProps = {
  item: Item;
  list: List;
  onChange(item: Item): void;
  onMove(item: Item): void;
  onDelete(item: Item): void;
  run(action: () => Promise<void>): Promise<void>;
};

// Ticking is the everyday action. At the end of the row: moving it alone to the other list (drawn
// as where it goes), editing and deleting.
function Row({ item, list, onChange, onMove, onDelete, run }: RowProps) {
  const config = LISTS[list];
  const isDone = item.status === config.done;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [note, setNote] = useState(item.note ?? "");
  // The status a tap was made from: until the item has moved on from it, the box shows the tap,
  // so the tick lands where it was tapped and the row then slides to its part.
  const [tapped, setTapped] = useState<string | null>(null);
  const checked = tapped === item.status ? !isDone : isDone;

  if (editing) {
    return (
      <li className="item editing" style={{ viewTransitionName: `item-${item.id}` }}>
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            run(async () => {
              onChange(await api.patch<Item>(`/api/items/${item.id}`, { name, note: note.trim() === "" ? null : note }));
              setEditing(false);
            });
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} aria-label="名前" maxLength={200} required />
          <input value={note} onChange={(e) => setNote(e.target.value)} aria-label="メモ" placeholder="メモ" maxLength={1000} />
          <div className="row-actions">
            <button className="primary">保存</button>
            <button type="button" onClick={() => setEditing(false)}>
              やめる
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="item" style={{ viewTransitionName: `item-${item.id}` }}>
      <label className="check">
        <input
          type="checkbox"
          checked={checked}
          aria-label={`${item.name} を${config.doneLabel}`}
          onChange={() => {
            // The tick answers at once; the server's answer replaces it (or a reload undoes it if that failed).
            const status = isDone ? config.open : config.done;
            setTapped(item.status);
            animate(() => onChange({ ...item, status }));
            run(async () => onChange(await api.patch<Item>(`/api/items/${item.id}`, { status })));
          }}
        />
        <span className="text">
          <span className="name">{item.name}</span>
          {item.note && <span className="note">{item.note}</span>}
        </span>
      </label>
      <button className="icon" aria-label={`${item.name} を${config.move}`} onClick={() => onMove(item)}>
        {config.other === "fridge" ? <FridgeIcon /> : <CartIcon />}
      </button>
      <button className="icon" aria-label={`${item.name} を編集`} onClick={() => setEditing(true)}>
        <PencilIcon />
      </button>
      <button className="icon" aria-label={`${item.name} を削除`} onClick={() => onDelete(item)}>
        <TrashIcon />
      </button>
    </li>
  );
}
