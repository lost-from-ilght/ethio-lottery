"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Upload,
  X,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle,
} from "lucide-react";
import { useTelegramAuth } from "./TelegramProvider";
import { useTranslation } from "./I18nProvider";

interface PaymentCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  poolId: string;
  poolTitle: string;
  numbers: number[];
  ticketPrice: number;
  onSuccess: () => void;
}

export function PaymentCheckoutModal({
  open,
  onClose,
  poolId,
  poolTitle,
  numbers,
  ticketPrice,
  onSuccess,
}: PaymentCheckoutModalProps) {
  const { paymentConfig, apiFetch } = useTelegramAuth();
  const { t } = useTranslation();
  const [provider, setProvider] = useState<"CBE" | "TELEBIRR">("CBE");
  const [copied, setCopied] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [txRef, setTxRef] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    status: string;
    txRef: string | null;
    failReason: string | null;
  } | null>(null);

  if (!open) return null;

  const totalAmount = numbers.length * ticketPrice;
  const accountValue =
    provider === "CBE"
      ? paymentConfig?.cbeAccount || "1000123456789"
      : paymentConfig?.telebirrPhone || "0911223344";
  const accountName =
    provider === "CBE"
      ? paymentConfig?.cbeName || t.common.appName
      : paymentConfig?.telebirrName || t.common.appName;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(accountValue);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file && !txRef.trim()) {
      setError(t.checkout.missingFile);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("poolId", poolId);
      formData.append("provider", provider);
      formData.append("numbers", JSON.stringify(numbers));
      if (txRef.trim()) {
        formData.append("txRef", txRef.trim());
      }
      if (file) {
        formData.append("screenshot", file);
      }

      const res = await apiFetch("/api/payments/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t.checkout.uploadFailed);
        return;
      }

      setResult({
        status: data.status,
        txRef: data.txRef,
        failReason: data.failReason,
      });
      onSuccess();
    } catch {
      setError(t.checkout.uploadNetworkError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl shadow-xl max-h-[92vh] overflow-y-auto p-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-slate-900 text-lg">
              {t.checkout.title}
            </h3>
            <p className="text-xs text-slate-500">{poolTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {result ? (
          <div className="py-6 text-center space-y-4">
            {result.status === "AUTO_APPROVED" ? (
              <>
                <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" />
                <h4 className="font-bold text-xl text-slate-900">
                  {t.checkout.confirmedTitle}
                </h4>
                <p className="text-sm text-slate-600">
                  {t.checkout.confirmedDesc}{" "}
                  {result.txRef && (
                    <span className="font-mono font-semibold text-slate-800">
                      ({result.txRef}){" "}
                    </span>
                  )}
                  <span className="font-bold text-emerald-700">
                    {numbers.join(", ")}
                  </span>
                </p>
              </>
            ) : result.status === "REJECTED" ? (
              <>
                <AlertCircle className="w-14 h-14 text-red-500 mx-auto" />
                <h4 className="font-bold text-xl text-slate-900">
                  {t.checkout.rejectedTitle}
                </h4>
                <p className="text-sm text-red-600">{result.failReason}</p>
              </>
            ) : (
              <>
                <Clock className="w-14 h-14 text-amber-500 mx-auto" />
                <h4 className="font-bold text-xl text-slate-900">
                  {t.checkout.pendingTitle}
                </h4>
                <p className="text-sm text-slate-600">
                  {t.checkout.pendingDesc} ({numbers.join(", ")})
                </p>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl text-sm"
            >
              {t.common.done}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex items-center justify-between">
              <div>
                <p className="text-xs text-emerald-800 font-medium">
                  {t.checkout.selectedNumbers} ({numbers.length})
                </p>
                <p className="text-sm font-bold text-emerald-950 mt-0.5">
                  {numbers.map((n) => `#${n}`).join(", ")}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-emerald-800 font-medium">
                  {t.checkout.total}
                </p>
                <p className="text-lg font-extrabold text-emerald-700">
                  {totalAmount} {t.common.currency}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
                {t.checkout.step1}
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setProvider("CBE")}
                  className={`py-2.5 px-3 rounded-xl border text-sm font-bold transition-all ${
                    provider === "CBE"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {t.checkout.cbeTransfer}
                </button>
                <button
                  type="button"
                  onClick={() => setProvider("TELEBIRR")}
                  className={`py-2.5 px-3 rounded-xl border text-sm font-bold transition-all ${
                    provider === "TELEBIRR"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {t.checkout.telebirr}
                </button>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  {provider === "CBE"
                    ? t.checkout.cbeAccount
                    : t.checkout.telebirrPhone}
                </span>
                <span className="text-xs font-medium text-slate-700">
                  {accountName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {accountValue}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 rounded-lg"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      {t.common.copied}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      {t.common.copy}
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                <strong>
                  {totalAmount} {t.common.currency}
                </strong>{" "}
                — {t.checkout.transferExact}
              </p>
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                {t.checkout.step2}
              </label>
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-4 cursor-pointer bg-slate-50/50 transition-colors">
                <Upload className="w-6 h-6 text-emerald-600 mb-1" />
                <span className="text-xs font-semibold text-slate-700 text-center">
                  {file ? file.name : t.checkout.tapToSelect}
                </span>
                <span className="text-[11px] text-slate-400 mt-0.5">
                  {t.checkout.fileHint}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>

              <div className="flex items-center gap-2">
                <div className="h-px bg-slate-200 flex-1" />
                <span className="text-[10px] font-bold text-slate-400 uppercase">
                  {t.checkout.orDivider}
                </span>
                <div className="h-px bg-slate-200 flex-1" />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {t.checkout.txRefLabel}
                </label>
                <input
                  type="text"
                  value={txRef}
                  onChange={(e) => setTxRef(e.target.value)}
                  placeholder={t.checkout.txRefPlaceholder}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-mono uppercase placeholder:normal-case placeholder:font-sans"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold py-3.5 rounded-xl text-sm shadow-sm transition-all"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.checkout.verifying}</span>
                </>
              ) : (
                <span>{t.checkout.submitBtn}</span>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
