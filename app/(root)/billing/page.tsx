import HeaderBox from '@/components/HeaderBox';
import PricingCards from '@/components/PricingCards';
import UsageDashboard from '@/components/UsageDashboard';
import { getAccounts } from '@/lib/actions/account.actions';
import { getLoggedInUser } from '@/lib/actions/user.actions';
import { countTransfersThisMonth } from '@/lib/usage';

const Billing = async () => {
  const loggedIn = await getLoggedInUser();
  if (!loggedIn) return null;

  const [accounts, transfersThisMonth] = await Promise.all([
    getAccounts({ userId: loggedIn.$id }),
    countTransfersThisMonth(loggedIn.$id).catch(() => null),
  ]);
  const currentPlan = loggedIn.planTier || 'free';

  return (
    <section className="page">
      <HeaderBox
        title="Billing and plans"
        subtext="Your plan and what you have used of it"
      />

      <UsageDashboard
        accountCount={accounts?.totalBanks || 0}
        transfersThisMonth={transfersThisMonth}
        currentPlan={currentPlan}
      />

      <div className="flex flex-col gap-4">
        <h2 className="text-20 font-medium text-ink">Available plans</h2>
        <PricingCards currentPlan={currentPlan} />
      </div>
    </section>
  );
};

export default Billing;
