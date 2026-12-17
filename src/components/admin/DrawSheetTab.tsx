"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Download, Copy, Check, Trophy, Loader2 } from "lucide-react";
import { useTranslation } from "@/components/I18nProvider";

interface DrawPool {
  id: string;
  title: string;
  type: "MANUAL_VIDEO" | "QUICK_PLAY";
  status: "OPEN" | "CLOSED" | "COMPLETED";
  totalSlots: number;
  paidCount: number;
  prizes: Array<{
    id: string;
    rank: number;
    title: string;
    winningNumber: number | null;
  }>;
}

export function DrawSheetTab() {
  const { t } = useTranslation();
  const [pools, setPools] = useState<DrawPool[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});
  const [winnerNums, setWinnerNums] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadPools = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/pools");
      if (res.ok) {
        const data = await res.json();
        setPools(
          (data.pools || []).filter(
            (p: DrawPool) => p.type === "MANUAL_VIDEO"
          )
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPools();
  }, [loadPools]);

  const handleExport = async (poolId: string, poolTitle: string) => {
    const res = await fetch(`/api/admin/pools/${poolId}/draw-sheet`);
    if (!res.ok) return;
    const data = await res.json();

    const blob = new Blob([data.csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${poolTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-draw-sheet.csv`;
    a.click();
    URL.revokeObjectURL(url);

    try {
      await navigator.clipboard.writeText(data.telegramMessage);
      setCopiedId(poolId);
      setTimeout(() => setCopiedId(null), 3000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handlePublishWinners = async (pool: DrawPool) => {
    const drawVideoUrl = videoUrls[pool.id] || "";
    if (!drawVideoUrl.trim()) {
      setStatusMsg(t.admin.videoLinkPlaceholder);
      return;
    }

    const winners = pool.prizes
      .map((pr) => ({
        prizeId: pr.id,
        winningNumber: Number(winnerNums[pr.id]),
      }))
      .filter((w) => Number.isInteger(w.winningNumber) && w.winningNumber > 0);

    if (winners.length === 0) {
      setStatusMsg(t.admin.enterWinners);
      return;
    }

    setSubmittingId(pool.id);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/admin/pools/${pool.id}/winners`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ drawVideoUrl, winners }),
      });
      if (res.ok) {
        setStatusMsg(`${pool.title} — ${t.common.completed}`);
        await loadPools();
      } else {
        const err = await res.json();
        setStatusMsg(err.error || "Failed");
      }
    } finally {
      setSubmittingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {statusMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-4 py-3 rounded-xl">
          {statusMsg}
        </div>
      )}

      {pools.map((pool) => (
        <div
          key={pool.id}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-slate-900 text-base">
                  {pool.title}
                </h3>
                <span
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                    pool.status === "CLOSED"
                      ? "bg-amber-100 text-amber-800"
                      : pool.status === "COMPLETED"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {pool.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {pool.paidCount} / {pool.totalSlots} {t.myTickets.statusPaid}
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleExport(pool.id, pool.title)}
              className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-4 py-2.5 rounded-xl"
            >
              {copiedId === pool.id ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>{t.admin.exportedMsg}</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>{t.admin.exportDrawSheet}</span>
                  <Copy className="w-3.5 h-3.5 opacity-70" />
                </>
              )}
            </button>
          </div>

          {pool.status !== "COMPLETED" && (
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
              <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-500" />
                {t.admin.enterWinners}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {pool.prizes.map((pr) => (
                  <div key={pr.id}>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      #{pr.rank}: {pr.title}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={pool.totalSlots}
                      placeholder={t.admin.winningPlaceholder}
                      value={winnerNums[pr.id] || ""}
                      onChange={(e) =>
                        setWinnerNums((prev) => ({
                          ...prev,
                          [pr.id]: e.target.value,
                        }))
                      }
                      className="w-full border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs font-bold"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  placeholder={t.admin.videoLinkPlaceholder}
                  value={videoUrls[pool.id] || ""}
                  onChange={(e) =>
                    setVideoUrls((prev) => ({
                      ...prev,
                      [pool.id]: e.target.value,
                    }))
                  }
                  className="flex-1 border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={submittingId === pool.id}
                  onClick={() => handlePublishWinners(pool)}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs px-4 py-2.5 rounded-xl shrink-0"
                >
                  {submittingId === pool.id
                    ? t.admin.publishing
                    : t.admin.publishResults}
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
