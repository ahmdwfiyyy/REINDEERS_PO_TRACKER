import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { errorText, sendJson } from "../api/client";
import type { AppConfig, User } from "../api/types";
import { useAuth } from "../context/AuthContext";
import { Banner, Modal, Spinner } from "./ui";

type DemoInfo = NonNullable<AppConfig["demo"]>;

/** "Try it as...": pick a role and you're signed in as that demo account, no password (DEMO_MODE only). */
export default function DemoChooser({ demo, onClose }: { demo: DemoInfo; onClose: () => void }) {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const start = async (email: string) => {
    setBusy(email);
    setError("");
    try {
      const data = await sendJson<{ token: string; user: User }>("/api/auth/demo-login", { email });
      signIn(data.token, data.user);
      navigate("/", { replace: true }); // "/" sends each role to its own start page
    } catch (err) {
      setError(errorText(err));
      setBusy(null);
    }
  };

  return (
    <Modal title="Try it as..." onClose={onClose}>
      <Banner notice={error ? { type: "error", text: error } : null} />
      <p className="text-sm text-slate-600">
        Each role sees the same orders from its own side. Sign out at any time to switch. Everything you change is wiped{" "}
        {demo.resets}.
      </p>
      <ul className="mt-5 space-y-2">
        {demo.accounts.map((a) => (
          <li key={a.email}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => start(a.email)}
              className="group flex w-full items-center justify-between gap-4 rounded-md border-[1.5px] border-line bg-white px-4 py-3 text-left transition-colors hover:border-ink disabled:opacity-60"
            >
              <span className="min-w-0">
                <span className="block font-bold text-ink">{a.label}</span>
                <span className="mt-0.5 block text-sm text-slate-600">{a.blurb}</span>
              </span>
              <span className="shrink-0 text-sm font-bold text-cobalt group-hover:text-cobalt-dark">
                {busy === a.email ? <Spinner className="border-cobalt/30 border-t-cobalt" /> : "Start"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
