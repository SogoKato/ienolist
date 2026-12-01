import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { api, type Me } from "../api";
import { describeError, guessDeviceName, registerPasskey } from "../passkeys";
import { useSession } from "../session";
import { DeviceNameField, ErrorText, Page, PasskeyNote } from "../ui";

export function Setup() {
  const { setMe } = useSession();
  const [, navigate] = useLocation();
  const [status, setStatus] = useState<{ initialized: boolean; needsSetupToken: boolean } | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [householdName, setHouseholdName] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [deviceName, setDeviceName] = useState(guessDeviceName());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get<{ initialized: boolean; needsSetupToken: boolean }>("/api/setup").then(setStatus, (e) => setError(describeError(e)));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const me = await registerPasskey<Me>("/api/setup/options", { displayName, householdName, setupToken: setupToken || undefined }, "/api/setup/finish", deviceName);
      setMe(me);
      navigate("/", { replace: true });
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  }

  if (status?.initialized) {
    return (
      <Page title="セットアップ済み">
        <p>このアプリはすでにセットアップされています。</p>
        <Link href="/login">ログインへ</Link>
      </Page>
    );
  }

  return (
    <Page title="最初のセットアップ" logo>
      <p>家のリストの設定を始めます。あなたがこの家の管理者になり、あとから家族を招待できます。</p>
      <PasskeyNote>ログインには、この端末の顔認証・指紋・画面ロックを使います（パスキー）。パスワードは不要です。</PasskeyNote>
      <form onSubmit={submit} className="stack">
        <label>
          あなたの名前
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={100} required autoComplete="name" />
        </label>
        <label>
          家の名前
          <input value={householdName} onChange={(e) => setHouseholdName(e.target.value)} maxLength={100} required placeholder="例: おうち" />
        </label>
        {status?.needsSetupToken && (
          <label>
            <span>
              あいことば
              <span className="hint">デプロイのときに決めたセットアップ用トークンです</span>
            </span>
            <input value={setupToken} onChange={(e) => setSetupToken(e.target.value)} type="password" required autoComplete="off" />
          </label>
        )}
        <DeviceNameField value={deviceName} onChange={setDeviceName} />
        <ErrorText>{error}</ErrorText>
        <button className="primary wide" disabled={busy}>
          パスキーを作って始める
        </button>
      </form>
    </Page>
  );
}
