import { cn, formatAmount } from '@/lib/utils'
import Link from 'next/link'
import React from 'react'
import { LogoMark } from './Logo'

type CardFaceProps = {
  name: string;
  institution: string;
  balance: number;
  holder: string;
  mask: string;
  currency?: string;
  className?: string;
};

// The bank card, built in code: deep ink surface, a chip, the balance and the mask.
export const CardFace = ({ name, institution, balance, holder, mask, currency, className }: CardFaceProps) => (
  <div
    className={cn(
      'relative flex aspect-[1.586/1] w-full flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(160deg,#0E3570_0%,#0A2650_100%)] p-5 text-white shadow-float',
      className
    )}
  >
    <LogoMark className="pointer-events-none absolute -bottom-16 -right-12 size-48 opacity-[0.06] [&_*]:fill-white" />

    <div className="relative flex items-start justify-between gap-3">
      <p className="truncate text-14 font-medium text-white/90">{name}</p>
      <p className="shrink-0 text-12 text-white/60">{institution}</p>
    </div>

    <div className="relative flex flex-col gap-3">
      <div className="h-7 w-9 rounded-md border border-black/10 bg-[linear-gradient(135deg,#E6D6AE_0%,#BFA672_100%)]" aria-hidden="true" />
      <p className="figure text-24 font-medium">{formatAmount(balance, currency)}</p>
    </div>

    <div className="relative flex items-end justify-between gap-3 text-12">
      <p className="truncate text-white/70">{holder}</p>
      {mask && <p className="figure shrink-0 text-white/80">•••• {mask}</p>}
    </div>
  </div>
)

const BankCard = ({ account, userName }: CreditCardProps) => {
  return (
    <div className="flex w-full max-w-[340px] flex-col gap-3">
      <Link
        href={`/transaction-history/?id=${account.id}`}
        className="rounded-2xl transition-transform active:scale-[0.99]"
        aria-label={`${account.name}, view transactions`}
      >
        <CardFace
          name={account.name}
          institution={account.institution}
          balance={account.currentBalance}
          currency={account.currency}
          holder={account.holder || userName}
          mask={account?.mask}
        />
      </Link>
    </div>
  )
}

export default BankCard
