import { ArrowLeftRight, CreditCard, Home, Landmark, MessageSquare, ReceiptText, Settings, Wallet } from "lucide-react";

export const sidebarLinks = [
  {
    icon: Home,
    route: "/",
    label: "Home",
  },
  {
    icon: Landmark,
    route: "/my-banks",
    label: "Accounts",
  },
  {
    icon: ReceiptText,
    route: "/transaction-history",
    label: "Transaction history",
  },
  {
    icon: ArrowLeftRight,
    route: "/payment-transfer",
    label: "Record transfer",
  },
  {
    icon: Wallet,
    route: "/wallet",
    label: "Wallet",
  },
  {
    icon: MessageSquare,
    route: "/assistant",
    label: "Assistant",
  },
  {
    icon: CreditCard,
    route: "/billing",
    label: "Billing",
  },
  {
    icon: Settings,
    route: "/settings",
    label: "Settings",
  },
];

// Categories and statuses are a small colored dot next to neutral text.
export const categoryColors: Record<string, string> = {
  "Food and Drink": "bg-[#C26B2B]",
  Travel: "bg-[#2F7D86]",
  Transfer: "bg-[#6B5BA7]",
  Payment: "bg-[#4B6584]",
  "Bank Fees": "bg-[#93570A]",
  Processing: "bg-caution",
  Success: "bg-positive",
  Failed: "bg-negative",
  Cancelled: "bg-negative",
  default: "bg-ink-3",
};
