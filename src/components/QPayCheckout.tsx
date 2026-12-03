"use client";
/* eslint-disable @next/next/no-img-element -- QR is a base64 data URL and bank logos are QPay-hosted */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import TermsModal from "@/components/TermsModal";
import Seal from "@/components/Seal";
import { primaryButton } from "@/components/PlanPass";

type Deeplink = { name: string; description: string; logo: string; link: string };
type Invoice = { qrImage: string; qrText: string; shortUrl: string | null; urls: Deeplink[] };

const POLL_MS = 5000;

export default function QPayCheckout({ authed, planId, amount, onPaid }: { authed: boolean; planId: string; amount: number; onPaid?: () => void }) {
  const [accepted, setAccepted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState("");
  const [requestId, setRequestId] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [invoiceAmount, setInvoiceAmount] = useState<number | null>(null);
  const [paid, setPaid] = useState(false);
  const doneRef = useRef(false);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setPaid(true);
    setTimeout(() => { if (onPaid) onPaid(); else window.location.reload(); }, 1800);
  }, [onPaid]);

  const check = useCallback(async (manual = false) => {
    if (!requestId || doneRef.current) return;
    if (manual) { setChecking(true); setErr(""); }
    try {
      // Polling reads our DB (settled by QPay's callback); only the button asks QPay directly.
      const r = manual
        ? await fetch("/api/payments/qpay/check", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId }), cache: "no-store",
          })
        : await fetch(`/api/payments/qpay/check?requestId=${encodeURIComponent(requestId)}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (d?.paid) finish();
      else if (manual) setErr(d?.error || "Төлбөр хараахан орж ирээгүй байна.");
    } catch {
      if (manual) setErr("Сүлжээний алдаа. Дахин оролдоно уу.");
    } finally {
      if (manual) setChecking(false);
    }
  }, [requestId, finish]);

  useEffect(() => {
    if (!requestId || paid) return;
    const id = setInterval(() => { if (document.visibilityState === "visible") void check(false); }, POLL_MS);
    const onFocus = () => { void check(false); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [requestId, paid, check]);

  const start = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/payments/qpay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ planId }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error || "QPay нэхэмжлэх үүсгэж чадсангүй");
      if (d.paid) { finish(); return; }
      setRequestId(d.requestId);
      setInvoice(d.invoice);
      if (typeof d.amount === "number") setInvoiceAmount(d.amount);
    } catch (e: unknown) {
      setErr((e instanceof Error && e.message) || "Алдаа гарлаа");
    } finally {
      setBusy(false);
    }
  };

  const priceFmt = (invoiceAmount ?? amount).toLocaleString("mn-MN");

  if (!authed) {
    return (
      <div>
        <p className="text-[14px] leading-6 text-zinc-600 dark:text-zinc-400">Төлбөр төлөхийн тулд эхлээд нэвтэрнэ үү. Нэвтэрсний дараа энэ хуудас руу буцаж ирнэ.</p>
        <Link href={`/login?next=${encodeURIComponent(`/plans/${planId}`)}`} className={`${primaryButton} mt-4`}>Нэвтрэх</Link>
      </div>
    );
  }

  if (paid) {
    return (
      <div>
        <Steps stage={3} />
        <div role="status" className="mt-6 flex flex-col items-center py-4 text-center">
          <Seal id="qpay-paid" animate className="h-32 w-32 text-seal" />
          <p className="mt-4 text-[18px] font-bold">Эрх нээгдлээ</p>
          <p className="mt-1 text-[14px] text-zinc-600 dark:text-zinc-400">Төлбөр орлоо. Хуудас шинэчлэгдэж байна…</p>
        </div>
      </div>
    );
  }

  if (invoice) {
    const hasApps = invoice.urls.length > 0;
    return (
      <div>
        <Steps stage={2} />

        <div role="status" className="mt-5 flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 dark:bg-amber-400/10">
          <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 motion-safe:animate-ping" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-amber-900 dark:text-amber-100">Төлбөр хүлээж байна</p>
            <p className="text-[12.5px] leading-5 text-amber-800/80 dark:text-amber-200/70">Төлсний дараа эрх автоматаар нээгдэнэ.</p>
          </div>
          <button
            type="button"
            onClick={() => void check(true)}
            disabled={checking}
            className="min-h-10 shrink-0 rounded-full border border-amber-300 bg-white px-4 text-[13px] font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-300/30 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-300/10"
          >
            {checking ? "Шалгаж байна…" : "Шалгах"}
          </button>
        </div>
        {err && <p role="alert" className="mt-2 text-[13px] text-rose-600 dark:text-rose-400">{err}</p>}

        <div className="mt-5 flex flex-col gap-5">
          {/* Every bank/wallet app QPay returned for this invoice. Per QPay docs the deeplinks are
              used exactly as received, never built or edited here. Phones see them first. */}
          {hasApps && (
            <section aria-labelledby="qpay-apps" className="order-1 sm:order-2">
              <h3 id="qpay-apps" className="text-[15px] font-semibold">Банкаа сонгоно уу</h3>
              <p className="mt-0.5 text-[13px] text-zinc-600 dark:text-zinc-400">Апп нээгдээд {priceFmt}₮-ийн төлбөр бэлэн болно.</p>
              <ul className="mt-3 grid grid-cols-4 gap-x-1 gap-y-2 sm:grid-cols-6">
                {invoice.urls.map((u) => (
                  <li key={u.name + u.link}>
                    <a href={u.link} className="group flex h-full flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2 text-center hover:bg-zinc-100 active:bg-zinc-200/70 dark:hover:bg-white/[0.06] dark:active:bg-white/10">
                      {u.logo ? (
                        <img src={u.logo} alt="" width={52} height={52} loading="lazy" className="h-[52px] w-[52px] rounded-[14px] bg-white object-cover ring-1 ring-black/5 dark:ring-white/10" />
                      ) : (
                        <span aria-hidden="true" className="flex h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-zinc-100 text-lg font-bold text-zinc-500 dark:bg-white/10">{(u.description || u.name).slice(0, 1)}</span>
                      )}
                      <span className="line-clamp-2 text-[11px] leading-tight text-zinc-700 dark:text-zinc-300">{u.description || u.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="qpay-qr" className="order-2 sm:order-1 flex flex-col items-center gap-4 rounded-2xl border border-zinc-200 p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5 dark:border-white/10">
            {invoice.qrImage ? (
              <img src={`data:image/png;base64,${invoice.qrImage}`} alt="QPay QR код" width={200} height={200} className="h-[184px] w-[184px] shrink-0 rounded-xl bg-white p-2 sm:h-[176px] sm:w-[176px]" />
            ) : (
              <p className="break-all font-mono text-[11px] text-zinc-500">{invoice.qrText}</p>
            )}
            <div className="text-center sm:text-left">
              <h3 id="qpay-qr" className="text-[15px] font-semibold">QR уншуулна уу</h3>
              <p className="mt-1 text-[13px] leading-5 text-zinc-600 dark:text-zinc-400">Банкны апп-ынхаа QR уншигчаар уншуулж төлнө.</p>
              <p className="mt-3 text-[13px] text-zinc-600 dark:text-zinc-400">Төлөх дүн</p>
              <p className="text-[26px] font-extrabold leading-tight tracking-tight tabular-nums">{priceFmt}₮</p>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Steps stage={1} />
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-zinc-200 p-4 dark:border-white/10">
        <input
          id="qpay-accept-terms"
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-zinc-300 accent-indigo-600 dark:border-white/20"
        />
        <span className="text-[14px] leading-6 text-zinc-700 dark:text-zinc-300">
          <button type="button" onClick={() => setTermsOpen(true)} className="font-semibold text-indigo-600 underline underline-offset-2 hover:text-indigo-500 dark:text-indigo-300 dark:hover:text-indigo-200">Үйлчилгээний нөхцөл</button>
          <label htmlFor="qpay-accept-terms" className="cursor-pointer select-none">-ийг уншиж, зөвшөөрч байна.</label>
        </span>
      </div>
      <button onClick={start} disabled={busy || !accepted} className={`${primaryButton} mt-4`}>
        {busy ? "Нэхэмжлэх үүсгэж байна…" : `QPay-ээр ${priceFmt}₮ төлөх`}
      </button>
      <p className="mt-3 text-center text-[13px] text-zinc-500">Дарахад банкны апп-ууд болон QR код гарч ирнэ.</p>
      {err && <p role="alert" className="mt-2 text-center text-[13px] text-rose-600 dark:text-rose-400">{err}</p>}
      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} />
    </div>
  );
}

const STEPS = ["Нэхэмжлэх", "Төлөх", "Эрх нээгдэнэ"];

// Where the buyer is in the payment: invoice → pay in the bank app → access opens.
function Steps({ stage }: { stage: 1 | 2 | 3 }) {
  return (
    <ol aria-label="Төлбөрийн явц" className="grid grid-cols-3 gap-2">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const reached = n <= stage;
        const current = n === stage;
        return (
          <li key={label} aria-current={current ? "step" : undefined} className="flex min-w-0 flex-col gap-2">
            <span className={`h-1 rounded-full ${reached ? "bg-indigo-600 dark:bg-indigo-400" : "bg-zinc-200 dark:bg-white/10"}`} />
            <span className={`truncate text-[12px] ${current ? "font-semibold text-zinc-900 dark:text-white" : reached ? "text-zinc-600 dark:text-zinc-300" : "text-zinc-400 dark:text-zinc-500"}`}>
              {n}. {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
