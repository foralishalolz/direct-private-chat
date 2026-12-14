import { useState } from "react";
import { LockKeyhole } from "lucide-react";
async function digest(pin: string, salt: string) {
  const utf = new TextEncoder(),
    key = await crypto.subtle.importKey(
      "raw",
      utf.encode(pin),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
  const bytes = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 600000,
      salt: utf.encode(salt),
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bytes)).join(".");
}
export function pinKey(uid: string) {
  return "duo-pin-v1-" + uid;
}
export default function PrivacyLock({
  uid,
  finished,
  setup = false,
  cancel,
  logout,
}: {
  uid: string;
  finished: () => void;
  setup?: boolean;
  cancel?: () => void;
  logout: () => void;
}) {
  const key = pinKey(uid),
    secret = localStorage.getItem(key);
  const [first, confirm] = useState(""),
    [pin, set] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  async function verify() {
    if (!secret && !setup) {
      finished();
      return;
    }
    if (setup && !first) {
      confirm(pin);
      set("");
      return;
    }
    if (setup && first !== pin) {
      confirm("");
      set("");
      warn("PINs did not match. Start again.");
      return;
    }
    wait(true);
    try {
      const salt = setup ? crypto.randomUUID() : secret!.split(":")[0],
        hash = salt + ":" + (await digest(pin, salt));
      if (setup) localStorage.setItem(key, hash);
      else if (hash !== secret) {
        set("");
        warn("Incorrect PIN.");
        return;
      }
      finished();
    } catch {
      warn("Could not verify. Check browser storage.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="du-center">
      <form
        className="du-lock"
        onSubmit={(e) => {
          e.preventDefault();
          void verify();
        }}
      >
        <LockKeyhole size={40} />
        <h2>
          {setup
            ? first
              ? "Confirm your PIN"
              : "Set a device PIN"
            : "Space locked"}
        </h2>
        {(setup || secret) && (
          <input
            autoFocus
            aria-label="Six-digit PIN"
            placeholder="6 digits"
            inputMode="numeric"
            type="password"
            autoComplete="off"
            minLength={6}
            maxLength={6}
            required
            value={pin}
            onChange={(e) => set(e.target.value.replace(/\D/g, ""))}
          />
        )}
        {error && <p>{error}</p>}
        <button disabled={busy} className="du-main">
          {setup ? "Continue" : secret ? "Unlock" : "Resume"}
        </button>
        <button className="du-link" type="button" onClick={cancel ?? logout}>
          {cancel ? "Cancel" : "Sign out"}
        </button>
      </form>
    </div>
  );
}
