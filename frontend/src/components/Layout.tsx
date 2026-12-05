import { useState } from "react";
import type { ReactNode } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useConfig } from "../api/client";
import { ROLE_LABELS } from "../api/format";
import type { Role } from "../api/types";
import { useUser, useAuth } from "../context/AuthContext";
import ChangePasswordModal from "./ChangePasswordModal";
import NotificationBell from "./NotificationBell";
import { AlertIcon, Brand, BuildingIcon, ChartIcon, ClipboardIcon, KeyIcon, TruckIcon } from "./ui";

// Menu per role
const NAV: Record<Role, [string, string, ReactNode][]> = {
  purchasing: [
    ["/dashboard", "Dashboard", <ChartIcon key="d" />],
    ["/pos", "Purchase orders", <ClipboardIcon key="p" />],
    ["/discrepancies", "Discrepancies", <AlertIcon key="x" />],
    ["/admin", "Vendors & users", <BuildingIcon key="v" />],
  ],
  vendor: [["/pos", "My purchase orders", <ClipboardIcon key="p" />]],
  receiving: [
    ["/incoming", "Incoming shipments", <TruckIcon key="i" />],
    ["/pos", "Purchase orders", <ClipboardIcon key="p" />],
  ],
};

function Header({ onChangePassword }: { onChangePassword: () => void }) {
  const user = useUser();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  return (
    // No overflow-hidden here: it would clip the notification dropdown. z-30 keeps the dropdown above the page.
    <header className="relative z-30 border-b-2 border-ink bg-white">
      <div className="mx-auto flex h-[76px] max-w-[1180px] items-center justify-between gap-3 px-5 sm:px-8">
        <Brand />
        <div className="flex items-center gap-1 sm:gap-3">
          <div className="hidden text-right md:block">
            <p className="text-sm font-bold leading-tight text-ink">{user.name}</p>
            <p className="text-xs text-slate-500">
              {user.role === "vendor" && user.vendor_name ? user.vendor_name : ROLE_LABELS[user.role]}
            </p>
          </div>
          <NotificationBell />
          {/* Shared demo logins keep their password, so there is nothing to change */}
          {!user.is_demo && (
            <button
              type="button"
              onClick={onChangePassword}
              aria-label="Change password"
              title="Change password"
              className="grid h-10 w-10 place-items-center rounded-md text-ink transition-colors hover:bg-canvas"
            >
              <KeyIcon className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              signOut();
              navigate("/", { replace: true }); // back to the landing page
            }}
            className="inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-md border-[1.5px] border-ink px-4 text-sm font-bold text-ink transition-colors hover:bg-canvas"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}

/** Public demo only: a one-line reminder that this is a sandbox that gets wiped. */
export function DemoBar() {
  const demo = useConfig()?.demo;
  if (!demo) return null;
  return (
    <div className="bg-ink px-4 py-2 text-center text-xs font-semibold text-white">
      Portfolio demo: try anything. All data resets {demo.resets}.
    </div>
  );
}

export default function Layout() {
  const user = useUser();
  const [changingPassword, setChangingPassword] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <DemoBar />
      <Header onChangePassword={() => setChangingPassword(true)} />

      <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-7 sm:px-8 sm:py-10">
        <nav aria-label="Sections" className="mb-7 flex w-full gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-line)]">
          {NAV[user.role].map(([to, label, icon]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-2 border-b-[3px] px-3 py-3 text-sm font-bold transition-colors ${
                  isActive ? "border-cobalt text-ink" : "border-transparent text-slate-500 hover:border-line hover:text-ink"
                }`
              }
            >
              {icon}
              {label}
            </NavLink>
          ))}
        </nav>
        <Outlet />
      </main>

      <footer className="border-t border-line py-6 text-center text-xs text-slate-500">
        Reindeers PO tracker. Built by Wafiy, 2026.
      </footer>

      {changingPassword && <ChangePasswordModal onClose={() => setChangingPassword(false)} />}
    </div>
  );
}
