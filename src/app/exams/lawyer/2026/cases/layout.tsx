import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Кейс бодлого",
  robots: { index: false, follow: false },
};

export default function CasesLayout({ children }: LayoutProps<"/exams/lawyer/2026/cases">) {
  return children;
}
