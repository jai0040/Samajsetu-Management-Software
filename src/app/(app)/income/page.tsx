import { TransactionListPage, type ListSP } from "@/features/finance/txn-list";
export const metadata = { title: "Income" };
export default async function Page({ searchParams }: { searchParams: Promise<ListSP> }) { return <TransactionListPage type="income" sp={await searchParams} />; }
