"use client";

import React, { useEffect, useState } from "react";
import {
  ShieldCheck,
  ClipboardCheck,
  Layers,
  FileSpreadsheet,
  BarChart3,
  LogOut,
  Loader2,
  Lock,
} from "lucide-react";
import { VerificationQueueTab } from "@/components/admin/VerificationQueueTab";
import { PoolsManagerTab } from "@/components/admin/PoolsManagerTab";
import { DrawSheetTab } from "@/components/admin/DrawSheetTab";
import { OverviewStatsTab } from "@/components/admin/OverviewStatsTab";
import { useTranslation } from "@/components/I18nProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

type AdminTab = "queue" | "pools" | "draw" | "stats";

export default function AdminDashboardPage() {
  const { t } = useTranslation();
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("queue");

  useEffect(() => {
    fetch("/api/admin/auth")
      .then((res) => res.json())
      .then((data) => setAuthenticated(Boolean(data.authenticated)))
      .catch(() => setAuthenticated(false));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        setAuthenticated(true);
        setPassword("");
      } else {
        const data = await res.json();
        setLoginError(data.error || "Invalid password");
      }
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
  };

  if (authenticated === null) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400">
        <Loader2 className="w-7 h-7 animate-spin" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-100">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-extrabold text-slate-900 text-lg">
                  {t.admin.loginTitle}
                </h1>
                <p className="text-xs text-slate-500">
                  {t.admin.loginSubtitle}
                </p>
              </div>
            </div>
            <LanguageSwitcher />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {t.admin.passwordLabel}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.admin.passwordPlaceholder}
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          {loginError && (
            <p className="text-xs font-semibold text-red-600">{loginError}</p>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm py-3 rounded-xl"
          >
            {loggingIn ? t.admin.signingIn : t.admin.signIn}
          </button>
        </form>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ElementType }> =
    [
      { id: "queue", label: t.admin.tabQueue, icon: ClipboardCheck },
      { id: "pools", label: t.admin.tabPools, icon: Layers },
      { id: "draw", label: t.admin.tabDraw, icon: FileSpreadsheet },
      { id: "stats", label: t.admin.tabStats, icon: BarChart3 },
    ];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-extrabold text-slate-900 text-base leading-tight">
                {t.admin.title}
              </h1>
              <p className="text-[11px] text-slate-500">{t.admin.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-red-600 bg-slate-100 hover:bg-red-50 px-3 py-2 rounded-xl transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.admin.signOut}</span>
            </button>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 flex gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? "border-emerald-600 text-emerald-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {activeTab === "queue" && <VerificationQueueTab />}
        {activeTab === "pools" && <PoolsManagerTab />}
        {activeTab === "draw" && <DrawSheetTab />}
        {activeTab === "stats" && <OverviewStatsTab />}
      </main>
    </div>
  );
}
