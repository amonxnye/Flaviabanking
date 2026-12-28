import GettingStarted from '@/components/GettingStarted';
import HeaderBox from '@/components/HeaderBox'
import RecentTransactions from '@/components/RecentTransactions';
import RightSidebar from '@/components/RightSidebar';
import TotalBalanceBox from '@/components/TotalBalanceBox';
import { getAccount, getAccounts } from '@/lib/actions/account.actions';
import { getLoggedInUser } from '@/lib/actions/user.actions';
import { getSetupProgress } from '@/lib/usage';

const Home = async ({ searchParams: { id, page } }: SearchParamProps) => {
  const currentPage = Number(page as string) || 1;
  const loggedIn = await getLoggedInUser();
  if (!loggedIn) return null;

  const accounts = await getAccounts({
    userId: loggedIn.$id
  })

  if(!accounts) return null;
  
  const accountsData = accounts?.data;
  const accountId = (id as string) || accountsData[0]?.id;

  const [account, progress] = await Promise.all([
    accountId ? getAccount({ accountId }) : null,
    getSetupProgress(loggedIn.$id, accountsData.length),
  ]);

  return (
    <section className="home">
      <div className="page min-w-0 flex-1">
        <header className="flex flex-col gap-6">
          <HeaderBox 
            title="Overview"
            subtext="Balances and recent activity across your accounts"
          />

          <TotalBalanceBox 
            accounts={accountsData}
            totalBanks={accounts?.totalBanks}
            totalCurrentBalance={accounts?.totalCurrentBalance}
            currency={accounts?.currency}
          />
        </header>

        <GettingStarted progress={progress} />

        {accountsData.length > 0 && (
          <RecentTransactions 
            accounts={accountsData}
            transactions={account?.transactions}
            accountId={accountId}
            page={currentPage}
          />
        )}
      </div>

      <RightSidebar 
        user={loggedIn}
        transactions={account?.transactions}
        accounts={accountsData?.slice(0, 2)}
      />
    </section>
  )
}

export default Home