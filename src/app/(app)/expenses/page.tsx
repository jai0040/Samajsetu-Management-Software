import { TransactionListPage, type ListSP } from "@/features/finance/txn-list";
export const metadata = { title: "Expenses" };
export default async function Page({ searchParams }: { searchParams: Promise<ListSP> }) { return <TransactionListPage type="expense" sp={await searchParams} />; }
