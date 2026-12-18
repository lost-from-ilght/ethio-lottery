"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Plus, Trash2, Upload, Loader2, Send, Pencil, X } from "lucide-react";
import { useTranslation } from "@/components/I18nProvider";

interface PoolPrizeInput {
  rank: number;
  title: string;
  imageUrl: string;
}

interface AdminPool {
  id: string;
  title: string;
  description: string | null;
  type: "MANUAL_VIDEO" | "QUICK_PLAY";
  totalSlots: number;
  ticketPrice: number;
  status: "OPEN" | "CLOSED" | "COMPLETED";
  bannerUrl?: string | null;
  featured: boolean;
  paidCount: number;
  pendingCount: number;
  prizes: PoolPrizeInput[];
}

export function PoolsManagerTab() {
  const { t } = useTranslation();
  const [pools, setPools] = useState<AdminPool[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [postingId, setPostingId] = useState<string | null>(null);
  const [postMsg, setPostMsg] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<"MANUAL_VIDEO" | "QUICK_PLAY">(
    "MANUAL_VIDEO"
  );
  const [totalSlots, setTotalSlots] = useState("100");
  const [ticketPrice, setTicketPrice] = useState("150");
  const [bannerUrl, setBannerUrl] = useState("");
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [featured, setFeatured] = useState(false);
  const [prizes, setPrizes] = useState<PoolPrizeInput[]>([
    { rank: 1, title: "", imageUrl: "/images/prizes/closet.svg" },
    { rank: 2, title: "", imageUrl: "/images/prizes/cash.svg" },
    { rank: 3, title: "", imageUrl: "/images/prizes/cash.svg" },
  ]);

  const loadPools = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/pools");
      if (res.ok) {
        const data = await res.json();
        setPools(data.pools || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPools();
  }, [loadPools]);

  const handleImageUpload = async (idx: number, file: File) => {
    setUploadError(null);
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/admin/upload-prize", {
      method: "POST",
      body: formData,
    });
    if (res.ok) {
      const data = await res.json();
      setPrizes((prev) =>
        prev.map((p, i) => (i === idx ? { ...p, imageUrl: data.url } : p))
      );
    } else {
      const err = await res.json().catch(() => ({}));
      setUploadError(err.error || "Failed to upload prize image");
    }
  };

  const handleBannerUpload = async (file: File) => {
    setUploadingBanner(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/upload-prize", {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        setBannerUrl(data.url);
      } else {
        const err = await res.json().catch(() => ({}));
        setUploadError(err.error || "Failed to upload banner image");
      }
    } catch {
      setUploadError("Network error while uploading banner image");
    } finally {
      setUploadingBanner(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setType("MANUAL_VIDEO");
    setTotalSlots("100");
    setTicketPrice("150");
    setBannerUrl("");
    setFeatured(false);
    setPrizes([
      { rank: 1, title: "", imageUrl: "/images/prizes/closet.svg" },
      { rank: 2, title: "", imageUrl: "/images/prizes/cash.svg" },
      { rank: 3, title: "", imageUrl: "/images/prizes/cash.svg" },
    ]);
  };

  const startEdit = (pool: AdminPool) => {
    setEditingId(pool.id);
    setTitle(pool.title);
    setDescription(pool.description || "");
    setType(pool.type);
    setTotalSlots(String(pool.totalSlots));
    setTicketPrice(String(pool.ticketPrice));
    setBannerUrl(pool.bannerUrl || "");
    setFeatured(pool.featured);
    setPrizes(
      pool.prizes.length > 0
        ? pool.prizes.map((pr) => ({
            rank: pr.rank,
            title: pr.title,
            imageUrl: pr.imageUrl,
          }))
        : [{ rank: 1, title: "", imageUrl: "/images/prizes/cash.svg" }]
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const validPrizes = prizes.filter((p) => p.title.trim().length > 0);
      const payload = {
        title,
        description,
        type,
        totalSlots: Number(totalSlots),
        ticketPrice: Number(ticketPrice),
        bannerUrl: bannerUrl || null,
        featured,
        prizes: validPrizes,
      };

      const res = editingId
        ? await fetch(`/api/admin/pools/${editingId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/admin/pools", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

      if (res.ok) {
        resetForm();
        await loadPools();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePool = async (id: string) => {
    if (!window.confirm(t.admin.deleteConfirm)) return;
    const res = await fetch(`/api/admin/pools/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (editingId === id) resetForm();
      await loadPools();
    }
  };

  const updateStatus = async (
    id: string,
    status: "OPEN" | "CLOSED" | "COMPLETED"
  ) => {
    await fetch(`/api/admin/pools/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await loadPools();
  };

  const handlePostToTelegram = async (id: string) => {
    setPostingId(id);
    setPostMsg(null);
    try {
      const res = await fetch(`/api/admin/pools/${id}/post-telegram`, {
        method: "POST",
      });
      if (res.ok) {
        setPostMsg("Posted available numbers table to Telegram!");
      } else {
        const err = await res.json().catch(() => ({}));
        setPostMsg(err.error || "Failed to post to Telegram");
      }
    } finally {
      setPostingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-extrabold text-slate-900 text-base">
            {editingId ? t.admin.editPoolTitle : t.admin.createPoolTitle}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              <X className="w-3.5 h-3.5" />
              {t.admin.cancelEdit}
            </button>
          )}
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="font-bold text-slate-700 block mb-1">
              {t.admin.poolTitleLabel}
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700 block mb-1">
              {t.admin.poolDescLabel}
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                {t.admin.poolTypeLabel}
              </label>
              <select
                value={type}
                onChange={(e) =>
                  setType(e.target.value as "MANUAL_VIDEO" | "QUICK_PLAY")
                }
                className="w-full border border-slate-200 rounded-xl px-2 py-2 text-xs font-semibold"
              >
                <option value="MANUAL_VIDEO">MANUAL_VIDEO</option>
                <option value="QUICK_PLAY">QUICK_PLAY</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                {t.admin.totalSlotsLabel}
              </label>
              <input
                type="number"
                min={2}
                required
                value={totalSlots}
                onChange={(e) => setTotalSlots(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                {t.admin.priceEtbLabel}
              </label>
              <input
                type="number"
                min={1}
                required
                value={ticketPrice}
                onChange={(e) => setTicketPrice(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-700 block mb-1">
              {t.admin.bannerLabel}
            </label>
            <div className="flex items-center gap-2">
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 font-semibold text-slate-700 shrink-0">
                {uploadingBanner ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{t.admin.bannerUploadBtn}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingBanner}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleBannerUpload(f);
                  }}
                />
              </label>
              {bannerUrl && (
                <img
                  src={bannerUrl}
                  alt="Banner preview"
                  className="h-9 w-16 object-cover rounded-lg border border-slate-200 shrink-0"
                />
              )}
            </div>
            {uploadError && (
              <p className="text-[11px] font-semibold text-red-600 mt-1">
                {uploadError}
              </p>
            )}
          </div>

          <label className="flex items-center gap-2 font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="rounded border-slate-300"
            />
            {t.admin.featuredLabel}
          </label>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700">
                {t.admin.rankedPrizes}
              </span>
              <button
                type="button"
                onClick={() =>
                  setPrizes((prev) => [
                    ...prev,
                    {
                      rank: prev.length + 1,
                      title: "",
                      imageUrl: "/images/prizes/cash.svg",
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-emerald-700 font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> {t.admin.addPrize}
              </button>
            </div>

            {prizes.map((pr, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200"
              >
                <span className="font-extrabold text-slate-500 w-6 text-center">
                  #{pr.rank}
                </span>
                <input
                  value={pr.title}
                  onChange={(e) =>
                    setPrizes((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, title: e.target.value } : item
                      )
                    )
                  }
                  placeholder={`#${pr.rank}`}
                  className="flex-1 border border-slate-200 bg-white rounded-lg px-2.5 py-1.5 text-xs"
                />
                <label className="cursor-pointer p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100">
                  <Upload className="w-3.5 h-3.5 text-slate-600" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(idx, f);
                    }}
                  />
                </label>
                {prizes.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setPrizes((prev) =>
                        prev
                          .filter((_, i) => i !== idx)
                          .map((item, i) => ({ ...item, rank: i + 1 }))
                      )
                    }
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm py-2.5 rounded-xl"
        >
          {saving
            ? editingId
              ? t.admin.updating
              : t.admin.creating
            : editingId
            ? t.admin.updatePoolBtn
            : t.admin.createPoolBtn}
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        <h2 className="font-extrabold text-slate-900 text-base">
          {t.admin.existingPools} ({pools.length})
        </h2>
        {postMsg && (
          <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            {postMsg}
          </p>
        )}
        {loading ? (
          <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
        ) : (
          pools.map((pool) => (
            <div
              key={pool.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-sm">
                    {pool.title}
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {pool.type}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {pool.ticketPrice} {t.common.currency} • {pool.paidCount} /{" "}
                  {pool.totalSlots} {t.common.slots}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(pool)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-xl"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{t.admin.editBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={postingId === pool.id}
                  onClick={() => handlePostToTelegram(pool.id)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1.5 rounded-xl disabled:opacity-60"
                >
                  {postingId === pool.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Telegram</span>
                </button>
                <select
                  value={pool.status}
                  onChange={(e) =>
                    updateStatus(
                      pool.id,
                      e.target.value as "OPEN" | "CLOSED" | "COMPLETED"
                    )
                  }
                  className="border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold bg-slate-50"
                >
                  <option value="OPEN">{t.common.open}</option>
                  <option value="CLOSED">{t.common.closed}</option>
                  <option value="COMPLETED">{t.common.completed}</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleDeletePool(pool.id)}
                  title={t.admin.deleteBtn}
                  className="p-1.5 text-red-500 hover:bg-red-50 rounded-xl"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
