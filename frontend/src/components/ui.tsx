import { useEffect } from "react";
import type { ReactNode, SelectHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import logo from "../assets/reindeers-logo.webp";

// ---------------------------------------------------------------------------
// Shared building blocks, styled like the Reindeers Shipping Portal so both apps look the same.
// Change a colour or an icon here and it updates everywhere.
// ---------------------------------------------------------------------------
export type Notice = { type: "success" | "error"; text: string } | null;
export type IconProps = { className?: string };

// ---------------------------------------------------------------------------
// Shared styles
// ---------------------------------------------------------------------------
/** White sheet with a black top rule (the Reindeers panel). */
export const panel = "relative overflow-hidden rounded-md border border-line border-t-2 border-t-ink bg-white";

// Buttons and inputs are built from a tone + a size, so a page never has to override
// a colour or height by appending classes (Tailwind does not guarantee which of two
// conflicting classes wins, which once made a button render white-on-white).
const INPUT_SIZES = {
  md: "h-12 px-4 text-[15px]",
  lg: "h-14 px-4 text-lg font-bold tabular-nums", // touch-friendly, for the receiving dock
} as const;
export const input = (size: keyof typeof INPUT_SIZES = "md") =>
  `w-full rounded-md border border-line bg-white outline-none transition-colors hover:border-slate-400 focus:border-cobalt focus:ring-2 focus:ring-mist disabled:cursor-not-allowed disabled:bg-canvas disabled:text-slate-500 ${INPUT_SIZES[size]}`;
export const inputCls = input("md");
export const textareaCls =
  "min-h-24 w-full rounded-md border border-line bg-white px-4 py-3 text-[15px] outline-none transition-colors hover:border-slate-400 focus:border-cobalt focus:ring-2 focus:ring-mist";
export const selectCls = `${inputCls} appearance-none pr-10`;

const BUTTON_TONES = {
  // Cobalt is reserved for actions
  primary: "bg-cobalt text-white hover:bg-cobalt-dark disabled:opacity-60",
  secondary: "border-[1.5px] border-ink bg-white text-ink hover:bg-canvas disabled:opacity-50",
  // Small, quiet button (filters, row actions, pager)
  quiet: "border border-line bg-white text-ink hover:border-ink disabled:opacity-50",
  danger: "border-[1.5px] border-red-700 bg-white text-red-700 hover:bg-red-50 disabled:opacity-50",
} as const;
const BUTTON_SIZES = {
  sm: "h-9 gap-1.5 rounded px-3 text-xs",
  md: "h-11 gap-2 rounded-md px-4 text-sm",
  lg: "h-12 gap-2 rounded-md px-6 text-sm",
  xl: "h-14 gap-2 rounded-md px-8 text-base", // touch-friendly
} as const;
export const button = (tone: keyof typeof BUTTON_TONES, size: keyof typeof BUTTON_SIZES) =>
  `inline-flex items-center justify-center font-bold transition-colors disabled:cursor-not-allowed ${BUTTON_TONES[tone]} ${BUTTON_SIZES[size]}`;

export const primaryBtn = button("primary", "lg");
export const secondaryBtn = button("secondary", "md");
export const smallBtn = button("quiet", "sm");
export const tableHead = "bg-canvas text-xs text-slate-500";
export const th = "px-4 py-3 font-semibold";
export const td = "px-4 py-3";
/** Segmented control (tabs inside a page) and its options. */
export const segmented = "inline-flex rounded bg-canvas p-0.5";
export const segment = (on: boolean) =>
  `rounded px-4 py-2 text-sm font-bold transition-colors ${on ? "bg-white text-ink shadow-sm" : "text-slate-500 hover:text-ink"}`;

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------
function Icon({ className = "h-5 w-5", d }: IconProps & { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d={d} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export const ArrowIcon = ({ className = "h-4 w-4" }: IconProps) => <Icon className={className} d="m9 18 6-6-6-6" />;
export const BackIcon = ({ className = "h-4 w-4" }: IconProps) => <Icon className={className} d="m15 18-6-6 6-6" />;
export const CheckIcon = ({ className = "h-4 w-4" }: IconProps) => <Icon className={className} d="m5 12 4.5 4.5L19 7" />;
export const SearchIcon = (p: IconProps) => <Icon {...p} d="M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM16 16l4 4" />;
export const ChartIcon = (p: IconProps) => <Icon {...p} d="M4 20V4m0 16h16M8 16v-5m4 5V8m4 8v-3" />;
export const ClipboardIcon = (p: IconProps) => (
  <Icon {...p} d="M9 4h6v3H9zM9 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3M8.5 11h7M8.5 15h5" />
);
export const TruckIcon = (p: IconProps) => (
  <Icon {...p} d="M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
);
export const BoxIcon = (p: IconProps) => <Icon {...p} d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 0v0M4 7.5l8 4.5 8-4.5M12 12v9" />;
export const UsersIcon = (p: IconProps) => (
  <Icon {...p} d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1m6.5-9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM21 19v-1a4 4 0 0 0-3-3.9M15.5 3.1a3.5 3.5 0 0 1 0 6.8" />
);
export const BuildingIcon = (p: IconProps) => <Icon {...p} d="M4 21V5l8-2v18M12 8h8v13M4 21h16M8 8h.01M8 12h.01M8 16h.01M16 12h.01M16 16h.01" />;
export const PlusIcon = (p: IconProps) => <Icon {...p} d="M12 5v14M5 12h14" />;
export const TrashIcon = (p: IconProps) => <Icon {...p} d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" />;
export const CloseIcon = (p: IconProps) => <Icon {...p} d="m6 6 12 12M18 6 6 18" />;
export const KeyIcon = (p: IconProps) => <Icon {...p} d="M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-3 3v9m0-4h3m-3 2h2" />;
export const EditIcon = (p: IconProps) => <Icon {...p} d="M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4" />;
export const AlertIcon = (p: IconProps) => (
  <Icon {...p} d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
);
export const PaperclipIcon = (p: IconProps) => (
  <Icon {...p} d="m20 11.5-8.5 8.5a5 5 0 0 1-7-7L13 4.5a3.5 3.5 0 0 1 5 5L9.5 18a2 2 0 0 1-3-3L14 7.5" />
);
export const BellIcon = (p: IconProps) => <Icon {...p} d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Zm4 4h4" />;
export const InboxIcon = (p: IconProps) => <Icon {...p} d="M4 13h4l2 3h4l2-3h4M4 13l2-8h12l2 8v6H4v-6Z" />;
export const ClockIcon = (p: IconProps) => <Icon {...p} d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4l3 2" />;

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------
export function Spinner({ className = "border-white/40 border-t-white" }: { className?: string }) {
  return <span className={`inline-block h-4 w-4 animate-spin rounded-full border-2 ${className}`} />;
}

export function Loading() {
  return (
    <div className="flex justify-center py-16">
      <Spinner className="h-6 w-6 border-cobalt/30 border-t-cobalt" />
    </div>
  );
}

/** Label + input wrapper used in forms. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

/** Native select with the brand chevron. */
export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select {...props} className={`${selectCls} ${className}`} />
      <svg viewBox="0 0 20 20" className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" fill="currentColor" aria-hidden="true">
        <path fillRule="evenodd" d="M5.3 7.7a1 1 0 0 1 1.4 0l3.3 3.3 3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" clipRule="evenodd" />
      </svg>
    </div>
  );
}

export function Banner({ notice }: { notice: Notice }) {
  if (!notice) return null;
  const style =
    notice.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800";
  return (
    <div role="alert" className={`mb-5 rounded-md border px-4 py-3 text-sm font-medium ${style}`}>
      {notice.text}
    </div>
  );
}

export type Tone = "slate" | "red" | "blue" | "green" | "amber" | "violet" | "navy" | "redSoft";

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: Tone }) {
  const tones: Record<Tone, string> = {
    slate: "bg-slate-100 text-slate-700",
    red: "bg-red-700 text-white", // a problem that needs action (open discrepancy)
    redSoft: "bg-red-50 text-red-800 ring-1 ring-inset ring-red-200", // late
    blue: "bg-mist text-cobalt-dark",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-800",
    violet: "bg-violet-50 text-violet-700",
    navy: "bg-ink text-white",
  };
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 text-xs font-bold ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-line bg-canvas/60 px-6 py-12 text-center">
      <p className="font-bold text-slate-700">{title}</p>
      {text && <p className="mt-1 text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 text-sm text-slate-500">
      <button type="button" className={smallBtn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span className="px-2">
        Page <strong className="text-ink">{page}</strong> of {pages}
      </span>
      <button type="button" className={smallBtn} disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
/** Logo + name, used in the app header and on the login page. */
export function Brand({ size = "md" }: { size?: "md" | "lg" }) {
  const big = size === "lg";
  return (
    <div className="flex items-center gap-3">
      <img src={logo} alt="" draggable={false} className={`${big ? "h-12 w-12" : "h-10 w-10"} shrink-0 select-none object-contain`} />
      <div className="leading-none">
        <p className={`font-wide font-extrabold tracking-[-0.01em] text-ink ${big ? "text-2xl" : "text-lg sm:text-xl"}`}>Reindeers</p>
        <p className="mt-1 text-xs font-medium text-slate-500">PO delivery tracker</p>
      </div>
    </div>
  );
}

/** White panel with a black top rule and a title area. */
export function Card({
  title,
  description,
  actions,
  children,
  className = "",
  bodyClassName = "p-5 sm:p-7",
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`${panel} ${className}`}>
      <div className="flex flex-col gap-3 border-b border-line-soft px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-7">
        <div className="min-w-0">
          <h2 className="font-wide text-xl font-bold tracking-[-0.01em] text-ink">{title}</h2>
          {description && <div className="mt-1 max-w-[70ch] text-sm text-slate-600">{description}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
      {children !== undefined && <div className={bodyClassName}>{children}</div>}
    </section>
  );
}

/** Pop-up dialog. */
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/45 px-4 py-8"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative w-full ${wide ? "max-w-4xl" : "max-w-lg"} overflow-hidden rounded-md border-t-2 border-ink bg-white shadow-[0_24px_60px_rgba(0,0,0,0.3)]`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line-soft px-5 py-4 sm:px-6">
          <h2 className="font-wide text-lg font-bold text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-2 text-slate-500 hover:bg-canvas hover:text-ink">
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
