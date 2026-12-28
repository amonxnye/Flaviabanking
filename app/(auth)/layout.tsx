import { CardFace } from "@/components/BankCard";
import TotalBalanceBox from "@/components/TotalBalanceBox";

// A static preview of the product: the balance across your accounts and one card.
const previewAccounts = [
  { id: "p1", name: "Stanbic business current", currency: "UGX", currentBalance: 18452000 },
  { id: "p2", name: "Centenary savings", currency: "UGX", currentBalance: 6210500 },
  { id: "p3", name: "Cash float", currency: "UGX", currentBalance: 1284000 },
] as Account[];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <main className="flex min-h-screen w-full justify-between bg-surface font-sans">
      <div className="flex w-full justify-center px-6 lg:w-1/2 lg:shrink-0">
        {children}
      </div>
      <div className="auth-asset" aria-hidden="true">
        <div className="relative w-[640px] shrink-0">
          <div className="pointer-events-none [&_.card]:shadow-float">
            <TotalBalanceBox
              accounts={previewAccounts}
              totalBanks={3}
              totalCurrentBalance={25946500}
              currency="UGX"
            />
          </div>
          <CardFace
            name="Stanbic business current"
            institution="Stanbic Bank"
            balance={18452000}
            currency="UGX"
            holder="Amara Nakato"
            mask="4821"
            className="-mt-6 ml-10 max-w-[320px]"
          />
        </div>
      </div>
    </main>
  );
}
