"use client";
import { useCallback, useEffect, useState } from "react";

type PlanRow = { id: string; title: string; defaultPrice: number; price: number };
type Settings = { maintenance: boolean; plans: PlanRow[]; limits: { min: number; max: number } };

const fmt = (n: number) => n.toLocaleString("mn-MN");

function PriceRow({ plan, limits, onSave }: { plan: PlanRow; limits: Settings["limits"]; onSave: (price: number | null) => Promise<void> }) {
  const [value, setValue] = useState(String(plan.price));
  const [busy, setBusy] = useState(false);
  const parsed = Number(value);
  const valid = Number.isInteger(parsed) && parsed >= limits.min && parsed <= limits.max;
  const changed = valid && parsed !== plan.price;

  const save = async (price: number | null) => {
    setBusy(true);
    try { await onSave(price); } finally { setBusy(false); }
  };

  return (
    <div className="rounded-xl border border-zinc-200 p-3 dark:border-white/10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">{plan.title}</p>
        <p className="text-xs text-zinc-500">
          Одоогийн үнэ: <b className="text-indigo-600 dark:text-indigo-300">{fmt(plan.price)}₮</b>
          {plan.price !== plan.defaultPrice && <> · үндсэн {fmt(plan.defaultPrice)}₮</>}
        </p>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`price-${plan.id}`}>{plan.title} үнэ</label>
        <input
          id={`price-${plan.id}`}
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))}
          className="w-36 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono dark:border-white/15 dark:bg-white/5"
        />
        <span className="text-sm text-zinc-500">₮</span>
        <button
          onClick={() => void save(parsed)}
          disabled={!changed || busy}
          className="min-h-9 rounded-full bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
        >
          {busy ? "Хадгалж байна…" : "Хадгалах"}
        </button>
        {plan.price !== plan.defaultPrice && (
          <button
            onClick={() => { setValue(String(plan.defaultPrice)); void save(null); }}
            disabled={busy}
            className="min-h-9 rounded-full border border-zinc-300 px-4 text-xs dark:border-white/15"
          >
            Үндсэн үнэ рүү буцаах
          </button>
        )}
      </div>
      {!valid && value !== "" && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fmt(limits.min)}–{fmt(limits.max)}₮ хооронд бүхэл тоо оруулна уу.</p>}
    </div>
  );
}

export default function AdminSettingsPanel() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [err, setErr] = useState("");
  const [toggling, setToggling] = useState(false);

  const patch = useCallback(async (body: object) => {
    setErr("");
    const r = await fetch("/api/admin/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(d.error || "Хадгалж чадсангүй"); return; }
    setSettings(d);
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/settings", { cache: "no-store" })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "Ачаалж чадсангүй"); return d; })
      .then((d) => { if (alive) setSettings(d); })
      .catch((e: Error) => { if (alive) setErr(e.message); });
    return () => { alive = false; };
  }, []);

  if (!settings) return <p className="mt-4 text-sm text-zinc-500">{err || "Ачааллаж байна…"}</p>;

  // Plans selling below their normal price (e.g. a 100₮ test price left on by mistake).
  const discounted = settings.plans.filter((plan) => plan.price < plan.defaultPrice);

  const toggleMaintenance = async () => {
    const next = !settings.maintenance;
    if (next && !confirm("Шинэчлэлтийн горим асаах уу? Админаас бусад хэрэглэгч сайтыг ашиглах боломжгүй болно.")) return;
    if (!next && discounted.length > 0) {
      const list = discounted.map((plan) => `${plan.title}: ${fmt(plan.price)}₮ (үндсэн ${fmt(plan.defaultPrice)}₮)`).join("\n");
      if (!confirm(`Анхаар: үнэ үндсэн үнээс доогуур байна.\n${list}\n\nГоримыг унтраавал хэн ч энэ үнээр эрх авах боломжтой болно. Үргэлжлүүлэх үү?`)) return;
    }
    setToggling(true);
    try { await patch({ maintenance: next }); } finally { setToggling(false); }
  };

  return (
    <div className="mt-4 grid gap-4">
      <section className={`rounded-2xl border p-4 sm:p-5 ${settings.maintenance ? "border-amber-300 bg-amber-50 dark:border-amber-400/30 dark:bg-amber-400/10" : "border-zinc-200 bg-white dark:border-white/10 dark:bg-white/[0.04]"}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Шинэчлэлтийн горим</h3>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {settings.maintenance
                ? "Асаалттай — хэрэглэгчид «Шинэчлэлт хийгдэж байна» хуудас харж байна. Админууд сайтыг бүрэн ашиглана."
                : "Унтраалттай — сайт бүх хэрэглэгчдэд нээлттэй."}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">Өөрчлөлт бүх серверт ~10 секундэд хүрнэ. Горим асаалттай үед админууд /admin хаягаар орж нэвтэрнэ.</p>
            {discounted.length > 0 && (
              <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                Үнэ үндсэн үнээс доогуур байна: {discounted.map((plan) => `${plan.title} ${fmt(plan.price)}₮`).join(", ")}. {settings.maintenance ? "Горимыг унтраахаас өмнө үндсэн үнэ рүү буцаана уу." : "Одоо хэн ч энэ үнээр эрх авах боломжтой."}
              </p>
            )}
          </div>
          <button
            role="switch"
            aria-checked={settings.maintenance}
            onClick={() => void toggleMaintenance()}
            disabled={toggling}
            className={`min-h-10 rounded-full px-5 text-sm font-semibold disabled:opacity-50 ${settings.maintenance ? "bg-amber-600 text-white hover:bg-amber-500" : "border border-zinc-300 hover:bg-zinc-50 dark:border-white/15 dark:hover:bg-white/5"}`}
          >
            {toggling ? "…" : settings.maintenance ? "Горимыг унтраах" : "Горимыг асаах"}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-white/[0.04]">
        <h3 className="text-sm font-semibold">Төлөвлөгөөний үнэ</h3>
        <p className="mt-1 text-xs text-zinc-500">Шинэ төлбөр (QPay, дансны хүсэлт) энэ үнээр үүснэ. Өмнө илгээсэн хүсэлтийн дүн өөрчлөгдөхгүй.</p>
        <div className="mt-3 grid gap-2">
          {settings.plans.map((plan) => (
            <PriceRow key={`${plan.id}:${plan.price}`} plan={plan} limits={settings.limits} onSave={(price) => patch({ planId: plan.id, price })} />
          ))}
        </div>
      </section>
      {err && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{err}</p>}
    </div>
  );
}
