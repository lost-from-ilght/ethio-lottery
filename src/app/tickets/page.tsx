"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Ticket,
  CheckCircle2,
  Clock,
  Lock,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { useTelegramAuth } from "@/components/TelegramProvider";
import { useTranslation } from "@/components/I18nProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

interface MyTicketItem {
  id: string;
  poolId: string;
  poolTitle: string;
  poolStatus: "OPEN" | "CLOSED" | "COMPLETED";
  drawVideoUrl: string | null;
  number: number;
  status: "LOCKED" | "PENDING_REVIEW" | "PAID";
  lockedUntil: string | null;
  createdAt: string;
  payment: {
    id: string;
    provider: string;
    txRef: string | null;
    amountExpected: number;
    status: string;
    failReason: string | null;
  } | null;
}

export default function MyTicketsPage() {
  const { apiFetch } = useTelegramAuth();
  const { t } = useTranslation();
  const [tickets, setTickets] = useState<MyTicketItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTickets = useCallback(async () => {
    try {
      const res = await apiFetch("/api/tickets/mine");
      if (res.ok) {
        const data = await res.json();
        setTickets(data.tickets || []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const statusBadge = (status: MyTicketItem["status"]) => {
    if (status === "PAID") {
      return (
        <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2.5 py-1 rounded-full">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {t.myTickets.statusPaid}
        </span>
      );
    }
    if (status === "PENDING_REVIEW") {
      return (
        <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[11px] font-bold px-2.5 py-1 rounded-full">
          <Clock className="w-3.5 h-3.5" />
          {t.myTickets.statusPending}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 text-[11px] font-bold px-2.5 py-1 rounded-full">
        <Lock className="w-3.5 h-3.5" />
        {t.myTickets.statusLocked}
      </span>
    );
  };

  return (
    <main className="max-w-md mx-auto pb-24 px-4 pt-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-extrabold text-xl text-slate-900">
            {t.myTickets.title}
          </h1>
          <p className="text-xs text-slate-500">{t.myTickets.subtitle}</p>
        </div>
        <LanguageSwitcher />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-14 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : tickets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <Ticket className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-600">
            {t.myTickets.empty}
          </p>
          <Link
            href="/"
            className="inline-block bg-emerald-600 text-white text-xs font-bold px-4 py-2.5 rounded-xl"
          >
            {t.myTickets.browsePools}
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((tk) => (
            <div
              key={tk.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center font-black text-emerald-700 text-base shrink-0">
                  #{tk.number}
                </div>
                <div className="min-w-0">
                  <Link
                    href={`/pool/${tk.poolId}`}
                    className="font-bold text-sm text-slate-900 hover:text-emerald-700 truncate block"
                  >
                    {tk.poolTitle}
                  </Link>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {tk.payment
                      ? `${tk.payment.provider}${tk.payment.txRef ? ` • ${tk.payment.txRef}` : ""}`
                      : t.myTickets.awaitingPayment}
                  </p>
                  {tk.drawVideoUrl && (
                    <a
                      href={tk.drawVideoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 mt-1"
                    >
                      {t.myTickets.watchVideo}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
              <div className="shrink-0">{statusBadge(tk.status)}</div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
