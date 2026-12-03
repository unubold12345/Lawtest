import Link from "next/link";

export const metadata = { title: "Шинэчлэлт хийгдэж байна", robots: { index: false, follow: false } };

// Shown by the proxy to non-admins while maintenance mode is on.
export default function MaintenancePage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-3xl dark:bg-indigo-500/15" aria-hidden="true">🛠️</div>
      <h1 className="mt-6 text-2xl font-extrabold tracking-tight sm:text-3xl">Шинэчлэлт хийгдэж байна</h1>
      <p className="mt-3 text-sm leading-7 text-zinc-600 sm:text-base dark:text-zinc-400">
        Lexlab-ийг сайжруулах ажил хийгдэж байна. Түр хүлээгээд дахин орж үзнэ үү. Таны явц, хадгалсан мэдээлэл хэвээр хадгалагдана.
      </p>
      <Link href="/login" className="mt-8 text-xs text-zinc-400 underline underline-offset-2 hover:text-zinc-600 dark:hover:text-zinc-300">
        Админ нэвтрэх
      </Link>
    </div>
  );
}
