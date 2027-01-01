import { Banknote, CreditCard, HandCoins, Landmark, PiggyBank, TrendingUp, type LucideIcon } from 'lucide-react';
import type { AccountType } from '../model/account';

const icons: Record<AccountType, LucideIcon> = {
  BANK: Landmark,
  CASH: Banknote,
  POT: PiggyBank,
  INVESTMENT: TrendingUp,
  CREDIT_CARD: CreditCard,
  RECEIVABLE: HandCoins,
};

/** Ícone do tipo da conta; decorativo, porque o nome do tipo vem ao lado. */
export default function AccountTypeIcon({ type }: { type: AccountType }) {
  const Icon = icons[type];
  return <Icon aria-hidden="true" className="shrink-0" size={14} />;
}
