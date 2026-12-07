import ExamCatalog from "@/components/ExamCatalog";

export const metadata = { title: "Шалгалтын сан" };
export const revalidate = false;
export default function ExamsPage() { return <ExamCatalog />; }
