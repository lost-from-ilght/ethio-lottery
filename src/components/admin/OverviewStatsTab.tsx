"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Wallet, ShieldCheck, Clock, Users } from "lucide-react";
import { useTranslation } from "@/components/I18nProvider";

interface StatsData {
  totalRevenueEtb: number;
  autoVerificationRate: number;
  pendingReviewsCount: number;
  uniquePlayers: number;
  autoApprovedCount: number;
  totalPayments: number;
  revenueByPool: Array<{
    id: string;
    title: string;
    status: string;
    collectedEtb: number;
    approvedPayments: number;
  }>;
}

export function OverviewStatsTab() {
  const { t } = useTranslation();
  const [stats, setStats] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setStats(data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (!stats) {
    return <p className="text-sm text-slate-500">{t.common.loading}</p>;
  }

  const cards = [
    {
      label: t.admin.totalCollected,
      value: `${stats.totalRevenueEtb.toLocaleString()} ${t.common.currency}`,
      icon: Wallet,
      color: "text-emerald-600 bg-emerald-50",
    },
    {
      label: t.admin.autoVerifyRate,
      value: `${stats.autoVerificationRate}%`,
      icon: ShieldCheck,
      color: "text-blue-600 bg-blue-50",
    },
    {
      label: t.admin.pendingReviews,
      value: String(stats.pendingReviewsCount),
      icon: Clock,
      color: "text-amber-600 bg-amber-50",
    },
    {
      label: t.admin.uniquePlayers,
      value: String(stats.uniquePlayers),
      icon: Users,
      color: "text-purple-600 bg-purple-50",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2"
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center ${c.color}`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-slate-500">{c.label}</p>
              <p className="text-xl font-extrabold text-slate-900">{c.value}</p>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 font-extrabold text-sm text-slate-900">
          {t.admin.etbPerPool}
        </div>
        <div className="divide-y divide-slate-100">
          {stats.revenueByPool.map((pool) => (
            <div
              key={pool.id}
              className="px-5 py-3 flex items-center justify-between text-xs"
            >
              <div>
                <p className="font-bold text-slate-900">{pool.title}</p>
                <p className="text-slate-500">
                  {pool.approvedPayments} {t.admin.approvedPaymentsCount} •{" "}
                  {pool.status}
                </p>
              </div>
              <span className="font-extrabold text-emerald-700 text-sm">
                {pool.collectedEtb.toLocaleString()} {t.common.currency}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
