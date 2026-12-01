import { useState, type ReactNode } from "react";
import { KeyIcon } from "./icons";
import { LinkFromHere, Top, type At } from "./nav";

// A page with its own title. Pages of the signed-in app start with the shared top (`at`: the tab
// the page belongs to, or the help or the settings); pages that are a step of something (signing
// in, setting up, joining, allowing a connection) have only their title, and the first ones a
// person sees (setting up, joining) the app's icon above it.
export function Page({ title, at, logo, children }: { title?: string; at?: At; logo?: boolean; children: ReactNode }) {
  return (
    <main className="page">
      {at && <Top at={at} />}
      {logo && <img className="logo" src="/icon.svg" alt="" width={56} height={56} />}
      {title && (
        <header className="bar">
          <h1>{title}</h1>
        </header>
      )}
      {children}
    </main>
  );
}

export const ErrorText = ({ children }: { children: ReactNode }) => (children ? <p className="error" role="alert">{children}</p> : null);

// What a passkey is, in a line, before someone makes their first one.
export const PasskeyNote = ({ children }: { children: ReactNode }) => (
  <p className="note-box">
    <KeyIcon />
    <span>{children}</span>
  </p>
);

// The name a new passkey is listed under. It is guessed from the browser, so it stays a line of
// text until the person asks to change it.
export function DeviceNameField({ value, onChange }: { value: string; onChange(value: string): void }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <label>
        この端末の名前
        <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={100} autoFocus />
      </label>
    );
  }
  return (
    <p className="device-name">
      この端末の名前：{value || "名前なし"} ・{" "}
      <button type="button" onClick={() => setEditing(true)}>
        変更
      </button>
    </p>
  );
}

// An empty list says what it is for, under a drawing of it, and leads to the help, which opens
// at that list.
export const Empty = ({ icon, children, more }: { icon: ReactNode; children: ReactNode; more: ReactNode }) => (
  <div className="empty">
    {icon}
    <p>{children}</p>
    <p className="muted">{more}</p>
    <LinkFromHere href="/help" className="more">
      使い方を見る ›
    </LinkFromHere>
  </div>
);

export function formatDate(seconds: number): string {
  return new Date(seconds * 1000).toLocaleDateString("ja-JP", { year: "numeric", month: "numeric", day: "numeric" });
}
