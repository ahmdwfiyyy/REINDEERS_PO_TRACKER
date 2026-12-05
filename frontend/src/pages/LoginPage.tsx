import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { errorText, sendJson, useConfig } from "../api/client";
import type { User } from "../api/types";
import { Banner, Brand, Field, Spinner, button, inputCls, panel, primaryBtn } from "../components/ui";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { user, signIn, loginNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const demo = useConfig()?.demo;

  const from = (location.state as { from?: string } | null)?.from ?? "/";
  if (user) return <Navigate to={from} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await sendJson<{ token: string; user: User }>("/api/auth/login", { email, password });
      signIn(data.token, data.user);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Brand size="lg" />
        </div>

        <section className={panel}>
          <div className="border-b border-line-soft px-6 py-6">
            <h1 className="font-wide text-2xl font-extrabold tracking-[-0.02em] text-ink">Sign in</h1>
            <p className="mt-1 text-sm text-slate-600">Follow your purchase orders from issue to delivery.</p>
          </div>

          <form onSubmit={submit} className="space-y-5 p-6">
            <Banner notice={error ? { type: "error", text: error } : loginNotice} />

            <Field label="Email">
              <input
                type="email"
                required
                autoFocus
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
              />
            </Field>

            <Field label="Password">
              <div className="relative">
                <input
                  type={show ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputCls} pr-20`}
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-bold text-cobalt hover:text-cobalt-dark"
                >
                  {show ? "Hide" : "Show"}
                </button>
              </div>
            </Field>

            <button type="submit" disabled={busy} className={`${primaryBtn} w-full`}>
              {busy ? (
                <>
                  <Spinner />
                  Signing in...
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </form>
        </section>

        {demo ? (
          // Public portfolio demo: the shared logins, one click to fill the form
          <section className={`${panel} mt-6`}>
            <div className="border-b border-line-soft px-6 py-4">
              <h2 className="font-wide text-lg font-extrabold tracking-[-0.02em] text-ink">Try the demo</h2>
              <p className="mt-1 text-sm text-slate-600">
                Sign in as any role. Try the whole flow: Purchasing issues a PO, the vendor acknowledges and ships it, Receiving
                checks it in. Data resets {demo.resets}.
              </p>
            </div>
            <ul className="divide-y divide-line-soft">
              {demo.accounts.map((a) => (
                <li key={a.email} className="flex items-center justify-between gap-3 px-6 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">{a.label}</p>
                    <p className="truncate text-xs text-slate-500">{a.email}</p>
                  </div>
                  <button
                    type="button"
                    className={`${button("secondary", "sm")} shrink-0 whitespace-nowrap`}
                    onClick={() => {
                      setEmail(a.email);
                      setPassword(demo.password);
                      setError("");
                    }}
                  >
                    Use this account
                  </button>
                </li>
              ))}
            </ul>
            <p className="border-t border-line-soft px-6 py-3 text-xs text-slate-500">
              Password for all: <span className="font-mono font-semibold text-ink">{demo.password}</span>
            </p>
          </section>
        ) : (
          <p className="mt-5 text-center text-sm text-slate-600">No account yet, or forgot your password? Ask Reindeers Purchasing.</p>
        )}
      </div>
    </div>
  );
}
