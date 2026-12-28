import HeaderBox from '@/components/HeaderBox'
import PaymentTransferForm from '@/components/PaymentTransferForm'
import { getAccounts } from '@/lib/actions/account.actions';
import { getLoggedInUser } from '@/lib/actions/user.actions';
import { ArrowLeftRight } from 'lucide-react';
import Link from 'next/link';

const Transfer = async () => {
  const loggedIn = await getLoggedInUser();
  if (!loggedIn) return null;

  const accounts = await getAccounts({
    userId: loggedIn.$id
  })

  if(!accounts) return null;
  
  const accountsData = accounts?.data;

  return (
    <section className="page">
      <HeaderBox 
        title="Record transfer"
        subtext="Move money between two of your accounts, for example from the bank to the cash box"
      />

      {accountsData.length > 1 ? (
        <PaymentTransferForm accounts={accountsData} />
      ) : (
        <div className="card flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
          <ArrowLeftRight size={24} strokeWidth={1.5} className="text-ink-3" aria-hidden="true" />
          <h2 className="text-16 font-medium text-ink">Add two accounts to record a transfer</h2>
          <p className="max-w-md text-14 text-ink-2">
            A transfer moves money from one of your accounts to another.
            {accountsData.length === 1 ? ' You have one so far.' : ''}
          </p>
          <Link href="/my-banks" className="btn-primary">Add an account</Link>
        </div>
      )}
    </section>
  )
}

export default Transfer