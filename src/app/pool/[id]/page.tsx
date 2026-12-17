"use client";

import React, { useEffect, useState, useCallback, use } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  Loader2,
  Trophy,
  AlertCircle,
} from "lucide-react";
import { useTelegramAuth } from "@/components/TelegramProvider";
import { PaymentCheckoutModal } from "@/components/PaymentCheckoutModal";
import { useTranslation } from "@/components/I18nProvider";
import type { PrizeItem } from "@/components/PoolCard";

interface TicketCell {
  number: number;
  status: "LOCKED" | "PENDING_REVIEW" | "PAID";
  lockedUntil: string | null;
  isMine: boolean;
}

interface PoolDetail {
  id: string;
  title: string;
  description: string | null;
  type: "MANUAL_VIDEO" | "QUICK_PLAY";
  totalSlots: number;
  ticketPrice: number;
  status: "OPEN" | "CLOSED" | "COMPLETED";
  prizes: PrizeItem[];
  tickets: TicketCell[];
}

function formatCountdown(iso: string | null, nowMs: number): string {
  if (!iso) return "";
  const diff = Math.max(0, Math.floor((new Date(iso).getTime() - nowMs) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function PoolNumberPickerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { apiFetch } = useTelegramAuth();
  const { t } = useTranslation();
  const [pool, setPool] = useState<PoolDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<number[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [locking, setLocking] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const loadPool = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/pools/${id}`);
      if (res.ok) {
        const data = await res.json();
        setPool(data.pool);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, id]);

  useEffect(() => {
    loadPool();
    const poll = setInterval(loadPool, 15000);
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [loadPool]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400">
        <Loader2 className="w-7 h-7 animate-spin" />
      </div>
    );
  }

  if (!pool) {
    return (
      <div className="max-w-md mx-auto p-6 text-center space-y-3">
        <p className="text-slate-600 font-semibold">{t.picker.notFound}</p>
        <Link href="/" className="text-emerald-600 font-bold text-sm underline">
          {t.common.backToHome}
        </Link>
      </div>
    );
  }

  const ticketMap = new Map<number, TicketCell>();
  for (const tk of pool.tickets) {
    ticketMap.set(tk.number, tk);
  }

  const toggleNumber = (num: number) => {
    setLockError(null);
    const cell = ticketMap.get(num);
    if (cell) {
      if (cell.status === "PAID" || cell.status === "PENDING_REVIEW") return;
      if (
        cell.status === "LOCKED" &&
        !cell.isMine &&
        cell.lockedUntil &&
        new Date(cell.lockedUntil).getTime() > nowMs
      ) {
        return;
      }
    }

    setSelected((prev) =>
      prev.includes(num)
        ? prev.filter((n) => n !== num)
        : [...prev, num].sort((a, b) => a - b)
    );
  };

  const handleCheckout = async () => {
    if (selected.length === 0) return;
    setLocking(true);
    setLockError(null);

    try {
      const res = await apiFetch(`/api/pools/${pool.id}/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ numbers: selected }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLockError(
          data.error +
            (data.conflictNumbers?.length
              ? ` (${data.conflictNumbers.join(", ")})`
              : "")
        );
        await loadPool();
        return;
      }

      setCheckoutOpen(true);
      await loadPool();
    } catch {
      setLockError(t.picker.lockNetworkError);
    } finally {
      setLocking(false);
    }
  };

  const totalCost = selected.length * pool.ticketPrice;

  return (
    <main className="max-w-md mx-auto pb-40 px-4 pt-4 space-y-4">
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="p-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="font-extrabold text-slate-900 text-base truncate">
            {pool.title}
          </h1>
          <p className="text-xs text-emerald-700 font-semibold">
            {pool.ticketPrice} {t.picker.perNumber} • {pool.totalSlots}{" "}
            {t.picker.totalSlots}
          </p>
        </div>
      </div>

      {pool.prizes.length > 0 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {pool.prizes.map((pr) => (
            <div
              key={pr.id}
              className="shrink-0 bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center gap-2 shadow-xs"
            >
              <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
              <div className="text-xs">
                <span className="font-bold text-slate-500 mr-1">
                  #{pr.rank}
                </span>
                <span className="font-semibold text-slate-800">{pr.title}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-white border border-slate-300" />
          {t.picker.available}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-emerald-600" />
          {t.picker.selected}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-amber-100 border border-amber-400" />
          {t.picker.locked}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-slate-200" />
          {t.picker.sold}
        </span>
      </div>

      {lockError && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold px-3 py-2.5 rounded-xl">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{lockError}</span>
        </div>
      )}

      <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
        {Array.from({ length: pool.totalSlots }, (_, i) => i + 1).map((num) => {
          const cell = ticketMap.get(num);
          const isSelected = selected.includes(num);
          const isPaid = cell?.status === "PAID";
          const isPending = cell?.status === "PENDING_REVIEW";
          const isActiveLock =
            cell?.status === "LOCKED" &&
            cell.lockedUntil &&
            new Date(cell.lockedUntil).getTime() > nowMs;

          let cellClass =
            "bg-white border-slate-200 text-slate-800 hover:border-emerald-500";
          let disabled = pool.status !== "OPEN";

          if (isPaid || isPending) {
            cellClass =
              "bg-slate-200/80 border-slate-200 text-slate-400 line-through cursor-not-allowed";
            disabled = true;
          } else if (isSelected) {
            cellClass =
              "bg-emerald-600 border-emerald-600 text-white shadow-sm ring-2 ring-emerald-200";
          } else if (isActiveLock) {
            if (cell?.isMine) {
              cellClass =
                "bg-amber-50 border-amber-400 text-amber-800 hover:border-emerald-500";
            } else {
              cellClass =
                "bg-amber-100/70 border-amber-300 text-amber-700 cursor-not-allowed";
              disabled = true;
            }
          }

          return (
            <button
              key={num}
              type="button"
              disabled={disabled}
              onClick={() => toggleNumber(num)}
              className={`relative h-12 rounded-xl border font-bold text-sm flex flex-col items-center justify-center transition-all ${cellClass}`}
            >
              <span>{num}</span>
              {isActiveLock && !isSelected && (
                <span className="text-[9px] font-semibold leading-none flex items-center gap-0.5 mt-0.5">
                  <Clock className="w-2.5 h-2.5" />
                  {formatCountdown(cell?.lockedUntil ?? null, nowMs)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {selected.length > 0 && (
        <div className="fixed bottom-16 inset-x-0 z-30 px-4 pb-3 pointer-events-none">
          <div className="max-w-md mx-auto bg-slate-900 text-white rounded-2xl p-3.5 shadow-xl border border-slate-700 flex items-center justify-between gap-3 pointer-events-auto">
            <div className="min-w-0">
              <p className="text-[11px] text-slate-300 truncate">
                {t.picker.selectedLabel}{" "}
                <span className="font-bold text-white">
                  {selected.map((n) => `#${n}`).join(", ")}
                </span>
              </p>
              <p className="text-base font-extrabold text-amber-400">
                {totalCost} {t.common.currency}
              </p>
            </div>
            <button
              type="button"
              disabled={locking}
              onClick={handleCheckout}
              className="shrink-0 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs px-4 py-3 rounded-xl transition-colors inline-flex items-center gap-1.5"
            >
              {locking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.picker.locking}</span>
                </>
              ) : (
                <span>{t.picker.checkoutAndPay}</span>
              )}
            </button>
          </div>
        </div>
      )}

      <PaymentCheckoutModal
        open={checkoutOpen}
        onClose={() => {
          setCheckoutOpen(false);
          setSelected([]);
          loadPool();
        }}
        poolId={pool.id}
        poolTitle={pool.title}
        numbers={selected}
        ticketPrice={pool.ticketPrice}
        onSuccess={() => {
          loadPool();
        }}
      />
    </main>
  );
}
