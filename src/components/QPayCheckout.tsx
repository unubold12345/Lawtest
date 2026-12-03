"use client";
/* eslint-disable @next/next/no-img-element -- QR is a base64 data URL and bank logos are QPay-hosted */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import TermsModal from "@/components/TermsModal";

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
    setTimeout(() => { if (onPaid) onPaid(); else window.location.reload(); }, 1200);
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

  const priceFmt = new Intl.NumberFormat("mn-MN").format(invoiceAmount ?? amount);

  if (!authed) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/plans/${planId}`)}`}
        className="flex w-full items-center justify-center rounded-full bg-indigo-600 px-4 py-3 text-center text-[14px] sm:text-base font-medium text-white shadow-sm shadow-indigo-600/30 hover:bg-indigo-500 dark:bg-gradient-to-r dark:from-indigo-500 dark:to-violet-500 dark:hover:from-indigo-400 dark:hover:to-violet-400 min-h-[48px]"
      >
        Нэвтэрч ороод QPay-ээр төлөх →
      </Link>
    );
  }

  if (paid) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center dark:border-emerald-400/30 dark:bg-emerald-400/10" role="status">
        <p className="text-2xl text-emerald-600 dark:text-emerald-400">✓</p>
        <p className="font-semibold text-emerald-700 dark:text-emerald-300">Төлбөр амжилттай — эрх нээгдлээ</p>
      </div>
    );
  }

  if (invoice) {
    return (
      <div className="space-y-4">
        {/* Phones: QPay's own bank/wallet picker page for this invoice (qpay.mn/q). Opens in a new tab
            so this one keeps watching and unlocks access as soon as the payment lands. */}
        {invoice.shortUrl && (
          <a
            href={invoice.shortUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[52px] w-full items-center justify-center rounded-full bg-indigo-600 px-4 py-3 text-center text-[15px] font-semibold text-white shadow-sm shadow-indigo-600/30 hover:bg-indigo-500 sm:hidden dark:bg-gradient-to-r dark:from-indigo-500 dark:to-violet-500"
          >
            Банкны апп сонгох →
          </a>
        )}
        <div className="flex flex-col items-center rounded-2xl border border-zinc-200 bg-white p-4 dark:border-white/15">
          {invoice.qrImage ? (
            <img src={`data:image/png;base64,${invoice.qrImage}`} alt="QPay QR код" width={220} height={220} className="h-[220px] w-[220px] rounded-lg bg-white p-1" />
          ) : (
            <p className="break-all font-mono text-[11px] text-zinc-500">{invoice.qrText}</p>
          )}
          <p className="mt-2 text-center text-[12px] sm:text-sm text-zinc-600 dark:text-zinc-400">
            Банкны апп-аараа QR уншуулж <b className="text-indigo-600 dark:text-indigo-300">{priceFmt}₮</b> төлнө үү.
          </p>
        </div>

        {!invoice.shortUrl && invoice.urls.length > 0 && (
          <div className="sm:hidden">
            <p className="mb-2 text-[12px] font-medium text-zinc-600 dark:text-zinc-400">Эсвэл банкны апп сонгох:</p>
            <div className="grid grid-cols-4 gap-2">
              {invoice.urls.map((u) => (
                <a key={u.name + u.link} href={u.link} className="flex flex-col items-center gap-1 rounded-xl border border-zinc-200 p-2 text-center dark:border-white/10">
                  {u.logo && <img src={u.logo} alt="" width={40} height={40} className="h-10 w-10 rounded-lg object-contain" loading="lazy" />}
                  <span className="line-clamp-2 text-[10px] leading-tight text-zinc-600 dark:text-zinc-400">{u.description || u.name}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center dark:border-amber-400/30 dark:bg-amber-400/10" role="status">
          <p className="text-[12px] sm:text-sm text-amber-800 dark:text-amber-200">⏳ Төлбөр хүлээж байна… Төлсний дараа эрх автоматаар нээгдэнэ.</p>
          <button
            type="button"
            onClick={() => void check(true)}
            disabled={checking}
            className="mt-2 inline-flex min-h-[36px] items-center justify-center rounded-full border border-amber-300 bg-white px-4 py-1.5 text-[12px] font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-400/30 dark:bg-white/5 dark:text-amber-200 dark:hover:bg-white/10"
          >
            {checking ? "Шалгаж байна…" : "↻ Төлбөр шалгах"}
          </button>
        </div>
        {err && <p className="text-center text-[12px] sm:text-sm text-rose-600 dark:text-rose-400">{err}</p>}
      </div>
    );
  }

  return (
    <div>
      <button
        onClick={start}
        disabled={busy || !accepted}
        className="w-full rounded-full bg-indigo-600 px-4 py-3 text-center text-[14px] sm:text-base font-medium text-white shadow-sm shadow-indigo-600/30 hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gradient-to-r dark:from-indigo-500 dark:to-violet-500 dark:hover:from-indigo-400 dark:hover:to-violet-400 min-h-[48px]"
      >
        {busy ? "QR үүсгэж байна…" : `QPay-ээр ${priceFmt}₮ төлөх`}
      </button>
      <div className="mt-3 flex items-start gap-2.5">
        <input
          id="qpay-accept-terms"
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-zinc-300 accent-indigo-600 dark:border-white/20"
        />
        <span className="text-[12px] sm:text-sm leading-snug text-zinc-600 dark:text-zinc-400">
          <label htmlFor="qpay-accept-terms" className="cursor-pointer select-none">Би </label>
          <button type="button" onClick={() => setTermsOpen(true)} className="cursor-pointer font-medium text-indigo-600 underline underline-offset-2 hover:text-indigo-500 dark:text-indigo-300 dark:hover:text-indigo-200">
            «Үйлчилгээний нөхцөл»
          </button>
          <label htmlFor="qpay-accept-terms" className="cursor-pointer select-none">-ийг уншиж танилцсан бөгөөд зөвшөөрч байна.</label>
        </span>
      </div>
      {err && <p className="mt-2 text-center text-[12px] sm:text-sm text-rose-600 dark:text-rose-400">{err}</p>}
      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} />
    </div>
  );
}
