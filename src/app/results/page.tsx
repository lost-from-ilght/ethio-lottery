"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Video, Loader2, ExternalLink } from "lucide-react";
import { useTelegramAuth } from "@/components/TelegramProvider";
import { useTranslation } from "@/components/I18nProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import type { PoolSummary } from "@/components/PoolCard";

export default function ResultsPage() {
  const { apiFetch } = useTelegramAuth();
  const { t } = useTranslation();
  const [pools, setPools] = useState<PoolSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadResults = useCallback(async () => {
    try {
      const res = await apiFetch("/api/pools?status=COMPLETED");
      if (res.ok) {
        const data = await res.json();
        setPools(data.pools || []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  const rankLabel = (rank: number) => {
    if (rank === 1) return t.results.place1;
    if (rank === 2) return t.results.place2;
    if (rank === 3) return t.results.place3;
    return `#${rank} ${t.results.placeSuffix}`;
  };

  return (
    <main className="max-w-md mx-auto pb-24 px-4 pt-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-extrabold text-xl text-slate-900">
            {t.results.title}
          </h1>
          <p className="text-xs text-slate-500">{t.results.subtitle}</p>
        </div>
        <LanguageSwitcher />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-14 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : pools.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          {t.results.empty}
        </div>
      ) : (
        <div className="space-y-4">
          {pools.map((pool) => (
            <div
              key={pool.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full">
                    {t.results.completedBadge}
                  </span>
                  <h2 className="font-extrabold text-slate-900 text-base mt-1">
                    {pool.title}
                  </h2>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  {pool.totalSlots} {t.common.slots}
                </span>
              </div>

              <div className="space-y-2 bg-slate-50 rounded-xl p-3 border border-slate-100">
                {pool.prizes.map((pr) => (
                  <div
                    key={pr.id}
                    className="flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-700 mr-1.5">
                        {rankLabel(pr.rank)}:
                      </span>
                      <span className="text-slate-600">{pr.title}</span>
                    </div>
                    <span className="font-black text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">
                      #{pr.winningNumber ?? "—"}
                    </span>
                  </div>
                ))}
              </div>

              {pool.drawVideoUrl && (
                <a
                  href={pool.drawVideoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition-colors"
                >
                  <Video className="w-4 h-4 text-amber-400" />
                  <span>{t.results.watchVideo}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
