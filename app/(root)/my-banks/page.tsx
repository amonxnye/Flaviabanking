import HeaderBox from '@/components/HeaderBox'
import ManageAccounts from '@/components/ManageAccounts';
import { getAccounts } from '@/lib/actions/account.actions';
import { getLoggedInUser } from '@/lib/actions/user.actions';

const MyBanks = async () => {
  const loggedIn = await getLoggedInUser();
  if (!loggedIn) return null;

  const accounts = await getAccounts({
    userId: loggedIn.$id
  })

  return (
    <section className="page">
        <HeaderBox 
          title="Accounts"
          subtext="The accounts you hold at banks, SACCOs and mobile money, and the ones you manage for clients"
        />

        <ManageAccounts accounts={accounts?.data || []} userName={loggedIn?.firstName} />
    </section>
  )
}

export default MyBanks
