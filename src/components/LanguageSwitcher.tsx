"use client";

import React from "react";
import { Globe } from "lucide-react";
import { useTranslation } from "./I18nProvider";

export function LanguageSwitcher() {
  const { locale, setLocale } = useTranslation();

  return (
    <button
      type="button"
      onClick={() => setLocale(locale === "am" ? "en" : "am")}
      title="Switch language / ቋንቋ ቀይር"
      className="inline-flex items-center gap-1 text-xs font-bold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-2.5 py-1.5 rounded-full shadow-xs transition-colors"
    >
      <Globe className="w-3.5 h-3.5 text-emerald-600" />
      <span>{locale === "am" ? "አማ | EN" : "EN | አማ"}</span>
    </button>
  );
}
