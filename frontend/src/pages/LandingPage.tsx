import { useState } from "react";
import { Link } from "react-router-dom";
import { useConfig } from "../api/client";
import logo from "../assets/reindeers-logo.webp";
import DemoChooser from "../components/DemoChooser";
import { Brand, primaryBtn, secondaryBtn } from "../components/ui";

// ---------------------------------------------------------------------------
// Landing page (public, shown before signing in). Same layout as the Reindeers Shipping Portal's.
// ---------------------------------------------------------------------------
const features: [string, string][] = [
  [
    "Status that updates itself",
    "Issued, preparing, on the way, partially delivered, delivered: worked out from what was shipped and accepted, never typed in by hand.",
  ],
  [
    "Partial deliveries handled",
    "Vendors can ship an order in parts. What's still outstanding is always shown, and a replacement is just another shipment.",
  ],
  [
    "Problems caught at the dock",
    "Short, extra, wrong or damaged goods are highlighted while Receiving counts, photos attached, and Purchasing is told at once.",
  ],
  ["Late orders don't slip by", "An overdue PO or shipment raises one alert, for Purchasing, the vendor and Receiving."],
  [
    "Each side sees only its own",
    "Vendors see only their own POs, Receiving sees what's coming, Purchasing sees everything. Checked by the server on every request.",
  ],
  ["A full paper trail", "Every status change on a timeline, with delivery orders, invoices and photos attached where they belong."],
];

const steps: [string, string][] = [
  ["Purchasing issues the PO", "Pick the vendor, add the items and quantities, and set the date you need them by."],
  ["The vendor ships it", "They acknowledge the PO, then dispatch it in one go or in parts, with the courier and tracking number."],
  ["Receiving checks it in", "Count what arrived. The PO updates itself, and anything wrong goes to Purchasing to resolve."],
];

// One line on the slip: how much of the ordered quantity has been accepted
const slipLines: { name: string; accepted: number; ordered: number; unit: string }[] = [
  { name: "Stainless steel tweezers", accepted: 50, ordered: 50, unit: "pcs" },
  { name: "Kapton tape 25mm", accepted: 30, ordered: 30, unit: "roll" },
  { name: "Copper lead frame strip", accepted: 0, ordered: 12.5, unit: "kg" },
];

/** The hero: a delivery slip for a PO that arrived in part, stamped by Receiving. */
function DeliverySlip() {
  const field = "border-ink px-4 py-3";
  const label = "block text-xs text-slate-500";
  return (
    <figure
      aria-label="Example: PO-2026-0003 from Borneo Precision Parts. Tweezers and tape have arrived in full; the copper lead frame, 12.5 kg, is still outstanding, so the PO is partially delivered."
      className="relative mx-auto w-full max-w-md rounded-sm border-2 border-ink bg-white text-ink shadow-[10px_10px_0_0_#0a3dff] lg:rotate-[1.5deg]"
    >
      <div className={`${field} flex items-center justify-between border-b-2`}>
        <span className="flex items-center gap-2">
          <img src={logo} alt="" className="h-7 w-7" />
          <span className="font-wide text-sm font-extrabold">Reindeers</span>
        </span>
        <span className="text-xs text-slate-500">Delivery slip</span>
      </div>

      <div className={`${field} relative border-b`}>
        <span className={label}>Purchase order</span>
        <span className="font-wide block text-2xl font-extrabold tracking-[-0.01em]">PO-2026-0003</span>
        <span className="mt-0.5 block truncate pr-28 text-sm text-slate-600">Borneo Precision Parts Sdn Bhd</span>
        {/* Receiving's rubber stamp, in the empty corner so it covers nothing */}
        <span
          aria-hidden="true"
          className="font-wide pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 -rotate-[9deg] rounded-sm border-[3px] border-cobalt px-2 py-0.5 text-center text-xs font-black sm:px-2.5 sm:py-1 sm:text-sm leading-tight text-cobalt"
        >
          Partially
          <br />
          delivered
        </span>
      </div>

      <div className="border-b-2 border-ink">
        <ul>
          {slipLines.map((line) => {
            const done = line.accepted >= line.ordered;
            return (
              <li key={line.name} className="border-b border-line-soft px-4 py-2.5 last:border-b-0">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate font-semibold">{line.name}</span>
                  <span className={`shrink-0 tabular-nums ${done ? "font-bold" : "text-slate-500"}`}>
                    {line.accepted} / {line.ordered} {line.unit}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line-soft">
                  <div className="h-full bg-ink" style={{ width: `${(line.accepted / line.ordered) * 100}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="px-4 pb-3 pt-4">
        <div className="barcode h-12" aria-hidden="true" />
        <p className="mt-2 text-xs text-slate-600">Lead frame still to come, on the vendor's next shipment</p>
      </div>
    </figure>
  );
}

export default function LandingPage() {
  const demo = useConfig()?.demo;
  const [choosing, setChoosing] = useState(false);
  const tryDemo = (className: string) => (
    <button type="button" onClick={() => setChoosing(true)} className={className}>
      Try the demo
    </button>
  );

  return (
    <div className="min-h-screen bg-white text-ink">
      {/* ---------- Navigation + hero ---------- */}
      <header className="border-b-2 border-ink">
        <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
          <nav className="flex h-[76px] items-center justify-between">
            <Brand />
            <Link to="/login" className={`${secondaryBtn} h-10`}>
              Sign in
            </Link>
          </nav>

          <div className="grid items-center gap-14 pb-16 pt-10 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24 lg:pt-16">
            <div>
              <h1 className="font-wide max-w-[15ch] text-4xl font-black leading-[1.02] tracking-[-0.035em] sm:text-6xl">
                Every purchase order, from issue to the dock.
              </h1>
              <p className="mt-6 max-w-[52ch] text-lg leading-8 text-slate-700">
                Purchasing issues the order, the vendor confirms and ships it, Receiving checks it in. Reindeers keeps each PO's
                status up to date by itself and flags anything late, short or damaged.
              </p>
              {demo ? (
                <>
                  <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-start">
                    {tryDemo(primaryBtn)}
                    <Link to="/login" className={`${secondaryBtn} h-12`}>
                      Sign in
                    </Link>
                  </div>
                  <p className="mt-3 text-sm text-slate-600">
                    No account needed: pick a role and look around. Demo data resets {demo.resets}.
                  </p>
                </>
              ) : (
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link to="/login" className={primaryBtn}>
                    Sign in
                  </Link>
                  <a href="#how" className={`${secondaryBtn} h-12`}>
                    How it works
                  </a>
                </div>
              )}
            </div>

            <DeliverySlip />
          </div>
        </div>
      </header>

      {/* ---------- What it does ---------- */}
      <section className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8 sm:py-20">
        <h2 className="font-wide mb-10 text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">What you get</h2>
        <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(([title, text]) => (
            <div key={title} className="border-t-2 border-ink pt-4">
              <dt className="text-lg font-bold">{title}</dt>
              <dd className="mt-2 max-w-[42ch] leading-7 text-slate-600">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ---------- How it works (a real sequence, so it's numbered) ---------- */}
      <section id="how" className="scroll-mt-4 border-y border-line bg-canvas">
        <div className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8 sm:py-20">
          <h2 className="font-wide mb-10 text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">How it works</h2>
          <ol className="grid gap-8 md:grid-cols-3">
            {steps.map(([title, text], index) => (
              <li key={title}>
                <span className="font-wide block text-5xl font-black text-cobalt" aria-hidden="true">
                  {index + 1}
                </span>
                <h3 className="mt-3 text-lg font-bold">{title}</h3>
                <p className="mt-2 max-w-[38ch] leading-7 text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- Call to action ---------- */}
      <section className="bg-ink text-white">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-6 px-5 py-14 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-wide text-3xl font-extrabold tracking-[-0.025em]">Follow one PO from start to finish.</h2>
            <p className="mt-2 text-slate-300">
              {demo
                ? "Try the demo as Purchasing, then a vendor, then Receiving, and watch the same order move."
                : "Sign in to see where your orders are."}
            </p>
          </div>
          {demo ? tryDemo(`${primaryBtn} shrink-0`) : (
            <Link to="/login" className={`${primaryBtn} shrink-0`}>
              Sign in
            </Link>
          )}
        </div>
      </section>

      <footer className="py-8 text-center text-xs text-slate-500">Reindeers PO tracker. Built by Wafiy, 2026.</footer>

      {choosing && demo && <DemoChooser demo={demo} onClose={() => setChoosing(false)} />}
    </div>
  );
}
