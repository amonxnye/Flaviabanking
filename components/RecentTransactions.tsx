import Link from 'next/link'
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BankTabItem } from './BankTabItem'
import BankInfo from './BankInfo'
import TransactionsTable from './TransactionsTable'
import { Pagination } from './Pagination'

const RecentTransactions = ({
  accounts,
  transactions = [],
  accountId,
  page = 1,
}: RecentTransactionsProps) => {
  const rowsPerPage = 10;
  const totalPages = Math.ceil(transactions.length / rowsPerPage);

  const indexOfLastTransaction = page * rowsPerPage;
  const indexOfFirstTransaction = indexOfLastTransaction - rowsPerPage;

  const currentTransactions = transactions.slice(
    indexOfFirstTransaction, indexOfLastTransaction
  )

  return (
    <section className="flex w-full flex-col gap-4">
      <header className="flex items-center justify-between">
        <h2 className="text-20 font-medium text-ink">Recent transactions</h2>
        <Link
          href={`/transaction-history/?id=${accountId}`}
          className="btn-secondary"
        >
          View all
        </Link>
      </header>

      <Tabs defaultValue={accountId} className="w-full">
        <TabsList className="custom-scrollbar flex h-auto w-full justify-start gap-6 overflow-x-auto rounded-none border-b border-line bg-transparent p-0">
          {accounts.map((account: Account) => (
            <TabsTrigger
              key={account.id}
              value={account.id}
              className="rounded-none p-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              <BankTabItem
                key={account.id}
                account={account}
                accountId={accountId}
              />
            </TabsTrigger>
          ))}
        </TabsList>

        {accounts.map((account: Account) => (
          <TabsContent
            value={account.id}
            key={account.id}
            className="mt-4 flex flex-col gap-4"
          >
            <BankInfo 
              account={account}
              accountId={accountId}
              type="full"
            />

            <TransactionsTable transactions={currentTransactions} currency={account.currency} compact />

            {totalPages > 1 && (
              <Pagination totalPages={totalPages} page={page} />
            )}
          </TabsContent>
        ))}
      </Tabs>
    </section>
  )
}

export default RecentTransactions
