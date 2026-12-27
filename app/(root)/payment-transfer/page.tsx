import HeaderBox from '@/components/HeaderBox'
import PaymentTransferForm from '@/components/PaymentTransferForm'
import { getAccounts } from '@/lib/actions/bank.actions';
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
        title="Transfer funds"
        subtext="Send an ACH transfer from one of your linked banks to another Horizon user"
      />

      {accountsData.length > 0 ? (
        <PaymentTransferForm accounts={accountsData} />
      ) : (
        <div className="card flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
          <ArrowLeftRight size={24} strokeWidth={1.5} className="text-ink-3" aria-hidden="true" />
          <h2 className="text-16 font-medium text-ink">Link a bank to send transfers</h2>
          <p className="max-w-md text-14 text-ink-2">
            Transfers leave from one of your linked banks. Link one first, then come back here.
          </p>
          <Link href="/my-banks" className="btn-primary">Link a bank</Link>
        </div>
      )}
    </section>
  )
}

export default Transfer