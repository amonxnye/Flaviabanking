import { Check } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/utils';
import type { SetupProgress } from '@/lib/usage';
import PlaidLink from './PlaidLink';

interface GettingStartedProps {
  user: User;
  progress: SetupProgress;
}

// The path from a new account to first value. Shown on Home until every step is done.
const GettingStarted = ({ user, progress }: GettingStartedProps) => {
  const steps = [
    {
      title: 'Create your account',
      detail: 'Done. Your Horizon account is ready.',
      done: true,
    },
    {
      title: 'Link your first bank',
      detail: 'See every balance in one place. Linking takes about a minute through Plaid.',
      done: progress.linkedBank,
      action: <PlaidLink user={user} variant="primary" />,
    },
    {
      title: 'Try mobile money on your own phone',
      detail: 'Request UGX 500 from your own MTN or Airtel number to see how a collection works.',
      done: progress.collectedPayment,
      action: <Link href="/wallet" className="btn-secondary">Try a test payment</Link>,
    },
    {
      title: 'Send your first transfer',
      detail: progress.linkedBank
        ? 'Pay another Horizon user from a linked bank with their shareable ID.'
        : 'Link a bank first. Then you can pay another Horizon user from it.',
      done: progress.sentTransfer,
      action: progress.linkedBank
        ? <Link href="/payment-transfer" className="btn-secondary">Send a transfer</Link>
        : null,
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  return (
    <section className="card flex flex-col gap-5 p-6" aria-labelledby="getting-started-title">
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="getting-started-title" className="text-20 font-medium text-ink">Get started</h2>
          <p className="text-13 text-ink-2">
            <span className="figure">{doneCount}</span> of <span className="figure">{steps.length}</span> done
          </p>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-label="Setup progress" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={steps.length}>
          <div className="h-full rounded-full bg-brand" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
        </div>
      </div>

      <ol className="flex flex-col divide-y divide-line">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-3 py-4 first:pt-0 last:pb-0">
            <span
              className={cn(
                'flex-center size-6 shrink-0 rounded-full border text-12',
                step.done ? 'border-brand bg-brand text-white' : 'border-line-strong text-ink-3'
              )}
              aria-hidden="true"
            >
              {step.done ? <Check size={14} strokeWidth={2} /> : <span className="figure">{i + 1}</span>}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <h3 className={cn('text-14 font-medium', step.done ? 'text-ink-3 line-through' : 'text-ink')}>
                  {step.title}
                  <span className="sr-only">{step.done ? ' (done)' : ' (to do)'}</span>
                </h3>
                <p className="text-13 text-ink-2">{step.detail}</p>
              </div>
              {!step.done && step.action && (
                <div className="shrink-0">{step.action}</div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
};

export default GettingStarted;
