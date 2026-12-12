import { useQuery } from "@tanstack/react-query";

import { api } from "../../lib/api";
import type { Transaction } from "../transactions/queries";

export const PERIOD_OPTIONS = [
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "last-7-days", label: "7 days" },
  { value: "last-30-days", label: "30 days" },
  { value: "this-year", label: "This year" },
  { value: "last-year", label: "Last year" },
] as const;

export type PeriodPreset = (typeof PERIOD_OPTIONS)[number]["value"];

export interface Dashboard {
  baseCurrency: string;
  period: { preset: string; from: string; to: string };
  totalBalance: string;
  netWorth: string;
  assets: string;
  liabilities: string;
  lifetimeSavings: string;
  income: string;
  expenses: string;
  savings: string;
  /** null when income is zero — render "—", never "0%". */
  savingsRate: number | null;
  spendingByCategory: {
    categoryId: string | null;
    categoryName: string;
    color: string | null;
    icon: string | null;
    total: string;
    share: number;
  }[];
  recentTransactions: Transaction[];
  unconvertedAccounts: { accountId: string; name: string; currency: string; balance: string }[];
}

export function useDashboard(preset: PeriodPreset) {
  return useQuery({
    queryKey: ["dashboard", { preset }],
    queryFn: () => api.get<Dashboard>("/api/v1/dashboard", { preset }),
  });
}

export interface SpendPace {
  /** Cumulative spending, day 1 … today (index 0 = day 1), in the base currency. */
  thisMonth: number[];
  /** Cumulative spending for every day of last month. */
  lastMonth: number[];
  daysInMonth: number;
}

/**
 * Daily spending for the Home and Insights pace charts: this month so far
 * against all of last month. Built from expense transactions, since the API
 * has no daily series.
 */
export function useSpendPace(todayDate: string) {
  const [y, m, d] = todayDate.split("-").map(Number) as [number, number, number];
  const lastStart = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
  return useQuery({
    queryKey: ["dashboard", "pace", todayDate],
    queryFn: async (): Promise<SpendPace> => {
      const items: Transaction[] = [];
      let cursor: string | undefined;
      // ponytail: 10 pages × 100 caps at 1,000 expenses over ~2 months; past that the
      // earliest days undercount. Add a daily-totals endpoint if real users get near it.
      for (let page = 0; page < 10; page++) {
        const res = await api.get<{ items: Transaction[]; nextCursor: string | null }>("/api/v1/transactions", {
          type: "EXPENSE",
          from: lastStart,
          to: todayDate,
          limit: "100",
          ...(cursor ? { cursor } : {}),
        });
        items.push(...res.items);
        if (!res.nextCursor) break;
        cursor = res.nextCursor;
      }
      const lastDays = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
      const thisDaily = new Array<number>(d).fill(0);
      const lastDaily = new Array<number>(lastDays).fill(0);
      for (const tx of items) {
        const [ty, tm, td] = tx.occurredOn.split("-").map(Number) as [number, number, number];
        const amount = Math.abs(Number(tx.baseAmount));
        if (ty === y && tm === m && td <= d) thisDaily[td - 1]! += amount;
        else if (tx.occurredOn.startsWith(lastStart.slice(0, 7))) lastDaily[td - 1]! += amount;
      }
      const cumulative = (a: number[]) => a.map(((s) => (v: number) => (s += v))(0));
      return {
        thisMonth: cumulative(thisDaily),
        lastMonth: cumulative(lastDaily),
        daysInMonth: new Date(Date.UTC(y, m, 0)).getUTCDate(),
      };
    },
  });
}
