"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Sparkles, ArrowRight } from "lucide-react";
import { useTranslation } from "./I18nProvider";

export interface PrizeItem {
  id: string;
  rank: number;
  title: string;
  imageUrl: string;
  winningNumber?: number | null;
}

export interface PoolSummary {
  id: string;
  title: string;
  description: string | null;
  type: "MANUAL_VIDEO" | "QUICK_PLAY";
  totalSlots: number;
  ticketPrice: number;
  status: "OPEN" | "CLOSED" | "COMPLETED";
  drawVideoUrl: string | null;
  bannerUrl?: string | null;
  featured: boolean;
  prizes: PrizeItem[];
  soldCount: number;
  paidCount: number;
  pendingCount: number;
  lockedCount: number;
}

export function PoolCard({ pool }: { pool: PoolSummary }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const firstPrize = pool.prizes[0];
  const progressPct = Math.min(
    100,
    Math.round((pool.soldCount / pool.totalSlots) * 100)
  );

  const rankBadge = (rank: number) => {
    if (rank === 1) return t.common.rank1;
    if (rank === 2) return t.common.rank2;
    if (rank === 3) return t.common.rank3;
    return `#${rank}`;
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
      {/* Top Banner / Poster Visual (falls back to prize placeholder) */}
      <div className="relative h-44 bg-gradient-to-br from-emerald-50 to-slate-100 flex items-center justify-center overflow-hidden">
        {pool.bannerUrl ? (
          <img
            src={pool.bannerUrl}
            alt={pool.title}
            className="w-full h-full object-cover"
          />
        ) : firstPrize?.imageUrl ? (
          <img
            src={firstPrize.imageUrl}
            alt={firstPrize.title}
            className="h-32 w-auto object-contain drop-shadow-sm p-4"
          />
        ) : (
          <Sparkles className="w-12 h-12 text-emerald-500" />
        )}
        <div className="absolute top-3 left-3 bg-emerald-600/95 backdrop-blur text-white text-xs font-bold px-2.5 py-1 rounded-full shadow-sm">
          {pool.ticketPrice} {t.poolCard.perTicketSuffix}
        </div>
        <div className="absolute top-3 right-3 bg-white/95 backdrop-blur text-slate-800 text-[11px] font-semibold px-2.5 py-1 rounded-full border border-slate-200 shadow-xs">
          {pool.totalSlots} {t.common.slots}
        </div>
      </div>

      {/* Body */}
      <div className="p-4 flex-1 flex flex-col">
        <h3 className="font-bold text-slate-900 text-base leading-snug">
          {pool.title}
        </h3>
        {pool.description && (
          <p className="text-xs text-slate-500 mt-1 line-clamp-2">
            {pool.description}
          </p>
        )}

        {/* Live Slot Progress Bar */}
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
            <span className="text-emerald-700">
              {pool.soldCount} / {pool.totalSlots} {t.poolCard.sold}
            </span>
            <span className="text-slate-400">{progressPct}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-emerald-600 rounded-full transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Expandable View Prizes */}
        {pool.prizes.length > 0 && (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-emerald-700 py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200/70 transition-colors"
            >
              <span>
                {t.poolCard.viewPrizes} ({pool.prizes.length})
              </span>
              {expanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            {expanded && (
              <ul className="mt-2 space-y-1.5 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                {pool.prizes.map((pr) => (
                  <li
                    key={pr.id}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-slate-700">
                      {rankBadge(pr.rank)}
                    </span>
                    <span className="text-slate-800 font-medium text-right">
                      {pr.title}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* CTA */}
        <div className="mt-4 pt-2">
          <Link
            href={`/pool/${pool.id}`}
            className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-sm py-3 px-4 rounded-xl shadow-sm transition-all"
          >
            <span>{t.poolCard.pickYourNumbers}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
