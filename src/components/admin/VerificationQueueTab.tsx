"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  CheckCircle2,
  XCircle,
  ZoomIn,
  X,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useTranslation } from "@/components/I18nProvider";

interface AdminPayment {
  id: string;
  provider: string;
  txRef: string | null;
  amountExpected: number;
  amountVerified: number | null;
  screenshotPath: string;
  status: string;
  failReason: string | null;
  createdAt: string;
  pool: { id: string; title: string };
  user: {
    id: string;
    telegramId: string;
    username: string | null;
    firstName: string;
  };
  numbers: number[];
}

export function VerificationQueueTab() {
  const { t } = useTranslation();
  const [subTab, setSubTab] = useState<"pending" | "auto">("pending");
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/payments?filter=${subTab}`);
      if (res.ok) {
        const data = await res.json();
        setPayments(data.payments || []);
      }
    } finally {
      setLoading(false);
    }
  }, [subTab]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleApprove = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/payments/${id}/approve`, {
        method: "POST",
      });
      if (res.ok) {
        await loadPayments();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (id: string) => {
    const reason = window.prompt(
      t.admin.rejectPrompt,
      t.admin.rejectDefaultReason
    );
    if (reason === null) return;

    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/payments/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      if (res.ok) {
        await loadPayments();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setSubTab("pending")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              subTab === "pending"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.admin.needsReview}
          </button>
          <button
            type="button"
            onClick={() => setSubTab("auto")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              subTab === "auto"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.admin.autoApprovedLog}
          </button>
        </div>

        <button
          type="button"
          onClick={loadPayments}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 px-3 py-1.5 rounded-xl"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {t.common.refresh}
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : payments.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          {subTab === "pending" ? t.admin.noPending : t.admin.noAuto}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {payments.map((p) => (
            <div
              key={p.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col gap-3"
            >
              <div className="flex gap-3">
                {p.screenshotPath ? (
                  <button
                    type="button"
                    onClick={() => setZoomImg(p.screenshotPath)}
                    className="relative w-24 h-28 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 group"
                  >
                    <img
                      src={p.screenshotPath}
                      alt="Receipt"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                      <ZoomIn className="w-5 h-5" />
                    </span>
                  </button>
                ) : (
                  <div className="w-24 h-28 rounded-xl border border-dashed border-slate-300 bg-slate-50 shrink-0 flex items-center justify-center text-center p-2">
                    <span className="text-[10px] font-bold text-slate-500">
                      TxRef Only
                    </span>
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 truncate">
                      {p.user.username
                        ? `@${p.user.username}`
                        : p.user.firstName}
                    </span>
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                      {p.provider} • {p.amountExpected} {t.common.currency}
                    </span>
                  </div>
                  <p className="text-slate-600 font-medium truncate">
                    {p.pool.title}
                  </p>
                  <p className="text-slate-800 font-bold">
                    {t.admin.numbersLabel}{" "}
                    {p.numbers.map((n) => `#${n}`).join(", ")}
                  </p>
                  {p.txRef && (
                    <p className="font-mono text-[11px] text-slate-600">
                      {t.admin.refLabel} {p.txRef}
                    </p>
                  )}
                  {p.failReason && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                      {p.failReason}
                    </p>
                  )}
                </div>
              </div>

              {subTab === "pending" && (
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => handleApprove(p.id)}
                    className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs py-2.5 rounded-xl"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {t.admin.approve}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => handleReject(p.id)}
                    className="inline-flex items-center justify-center gap-1.5 bg-red-50 hover:bg-red-100 disabled:opacity-60 text-red-700 border border-red-200 font-bold text-xs py-2.5 rounded-xl"
                  >
                    <XCircle className="w-4 h-4" />
                    {t.admin.reject}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {zoomImg && (
        <div
          onClick={() => setZoomImg(null)}
          className="fixed inset-0 z-50 bg-slate-900/85 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setZoomImg(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomImg}
            alt="Zoomed Receipt"
            className="max-h-[90vh] max-w-full rounded-xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
