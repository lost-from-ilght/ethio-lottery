"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Sparkles,
  Zap,
  ShieldCheck,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { PoolCard, PoolSummary } from "@/components/PoolCard";
import { PaymentCheckoutModal } from "@/components/PaymentCheckoutModal";
import { useTelegramAuth } from "@/components/TelegramProvider";
import { useTranslation } from "@/components/I18nProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export default function HomePage() {
  const { user, isMockMode, apiFetch } = useTelegramAuth();
  const { t } = useTranslation();
  const [pools, setPools] = useState<PoolSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [quickPlayOpen, setQuickPlayOpen] = useState(false);
  const [quickPlayCount, setQuickPlayCount] = useState<number>(1);
  const [quickPlayNumbers, setQuickPlayNumbers] = useState<number[]>([]);
  const [quickPlayLoading, setQuickPlayLoading] = useState(false);
  const [quickPlayError, setQuickPlayError] = useState<string | null>(null);

  const loadPools = useCallback(async () => {
    try {
      const res = await apiFetch("/api/pools?status=OPEN");
      if (res.ok) {
        const data = await res.json();
        setPools(data.pools || []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadPools();
  }, [loadPools]);

  const manualPools = pools.filter((p) => p.type === "MANUAL_VIDEO");
  const featuredPool =
    manualPools.find((p) => p.featured) || manualPools[0] || null;
  const quickPlayPool = pools.find((p) => p.type === "QUICK_PLAY") || null;

  const handleQuickPlayBuy = async (count: number) => {
    if (!quickPlayPool) return;
    setQuickPlayCount(count);
    setQuickPlayLoading(true);
    setQuickPlayError(null);

    try {
      const res = await apiFetch(`/api/pools/${quickPlayPool.id}/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quickPlayCount: count }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuickPlayError(data.error || t.home.quickPlayError);
        return;
      }
      setQuickPlayNumbers(data.numbers);
      setQuickPlayOpen(true);
    } catch {
      setQuickPlayError(t.home.networkError);
    } finally {
      setQuickPlayLoading(false);
    }
  };

  return (
    <main className="max-w-md mx-auto pb-24 px-4 pt-4 space-y-6">
      {/* Top Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-lg shadow-sm shrink-0">
            E
          </div>
          <div className="min-w-0">
            <h1 className="font-extrabold text-slate-900 text-base leading-tight truncate">
              {t.common.appName}
            </h1>
            <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1 truncate">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.common.tagline}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <LanguageSwitcher />
          {user && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold bg-white border border-slate-200 px-2.5 py-1.5 rounded-full text-slate-700">
              👋 {user.firstName}
              {isMockMode && (
                <span className="text-[10px] text-amber-600 font-bold">
                  {t.common.devBadge}
                </span>
              )}
            </span>
          )}
        </div>
      </header>

      {/* Hero Banner */}
      {featuredPool && (
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-800 text-white shadow-md min-h-[176px]">
          {featuredPool.bannerUrl && (
            <>
              <img
                src={featuredPool.bannerUrl}
                alt={featuredPool.title}
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/90 via-emerald-900/75 to-transparent" />
            </>
          )}
          <div className="relative z-10 p-5 max-w-[82%]">
            <span className="inline-flex items-center gap-1 bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full">
              <Sparkles className="w-3 h-3" />
              {t.home.featuredBadge}
            </span>
            <h2 className="text-xl font-extrabold mt-2.5 leading-snug drop-shadow-xs">
              {featuredPool.title}
            </h2>
            <p className="text-xs text-emerald-100 mt-1">
              {featuredPool.ticketPrice} {t.common.currency} {t.common.perTicket}{" "}
              • {featuredPool.totalSlots - featuredPool.soldCount}{" "}
              {t.home.slotsLeft}
            </p>
            <Link
              href={`/pool/${featuredPool.id}`}
              className="mt-4 inline-flex items-center gap-1.5 bg-white text-emerald-800 hover:bg-emerald-50 font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm transition-colors"
            >
              <span>{t.home.pickLuckyNumber}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {!featuredPool.bannerUrl && featuredPool.prizes[0]?.imageUrl && (
            <img
              src={featuredPool.prizes[0].imageUrl}
              alt={featuredPool.prizes[0].title}
              className="absolute -right-2 bottom-2 w-28 h-28 object-contain opacity-95 drop-shadow-md pointer-events-none"
            />
          )}
        </section>
      )}

      {/* Active Multi-Prize Lotteries */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold text-slate-900 text-base">
            {t.home.activeLotteries}
          </h2>
          <span className="text-xs font-semibold text-slate-500">
            {manualPools.length} {t.home.openCount}
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : manualPools.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500">
            {t.home.noOpenPools}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {manualPools.map((pool) => (
              <PoolCard key={pool.id} pool={pool} />
            ))}
          </div>
        )}
      </section>

      {/* Quick Play Strip */}
      {quickPlayPool && (
        <section className="space-y-2.5">
          <div className="flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-500 fill-amber-500" />
            <h2 className="font-extrabold text-slate-900 text-sm uppercase tracking-wide">
              {t.home.quickPlayTitle}
            </h2>
          </div>

          <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl overflow-hidden shadow-sm border border-slate-700">
            {quickPlayPool.bannerUrl && (
              <img
                src={quickPlayPool.bannerUrl}
                alt={quickPlayPool.title}
                className="w-full h-24 object-cover border-b border-slate-700"
              />
            )}
            <div className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block bg-amber-400 text-slate-950 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                  {t.home.autoDrawBadge}
                </span>
                <h3 className="font-extrabold text-base mt-1.5">
                  {quickPlayPool.title}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {quickPlayPool.soldCount} / {quickPlayPool.totalSlots}{" "}
                  {t.home.ticketsSold}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-lg font-black text-amber-400">
                  {quickPlayPool.ticketPrice} {t.common.currency}
                </span>
                <p className="text-[10px] text-slate-400">
                  {t.common.perTicket}
                </p>
              </div>
            </div>

            {quickPlayError && (
              <p className="text-xs text-red-300 mt-2">{quickPlayError}</p>
            )}

            <div className="grid grid-cols-3 gap-2 mt-4">
              {[1, 5, 10].map((qty) => (
                <button
                  key={qty}
                  type="button"
                  disabled={quickPlayLoading}
                  onClick={() => handleQuickPlayBuy(qty)}
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs py-2.5 px-2 rounded-xl transition-colors text-center"
                >
                  {quickPlayLoading && quickPlayCount === qty ? (
                    <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                  ) : (
                    <>
                      {qty}{" "}
                      {qty === 1 ? t.common.ticket : t.common.tickets}
                      <span className="block text-[10px] text-emerald-100 font-medium">
                        {qty * quickPlayPool.ticketPrice} {t.common.currency}
                      </span>
                    </>
                  )}
                </button>
              ))}
            </div>
            </div>
          </div>
        </section>
      )}

      {quickPlayPool && (
        <PaymentCheckoutModal
          open={quickPlayOpen}
          onClose={() => setQuickPlayOpen(false)}
          poolId={quickPlayPool.id}
          poolTitle={quickPlayPool.title}
          numbers={quickPlayNumbers}
          ticketPrice={quickPlayPool.ticketPrice}
          onSuccess={loadPools}
        />
      )}
    </main>
  );
}
