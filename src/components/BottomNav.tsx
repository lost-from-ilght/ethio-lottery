"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Ticket, Trophy } from "lucide-react";
import { useTranslation } from "./I18nProvider";

export function BottomNav() {
  const pathname = usePathname();
  const { t } = useTranslation();

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const tabs = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/tickets", label: t.nav.myTickets, icon: Ticket },
    { href: "/results", label: t.nav.results, icon: Trophy },
  ];

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 safe-area-pb">
      <div className="max-w-md mx-auto flex items-center justify-around h-16 px-2">
        {tabs.map((tab) => {
          const active =
            tab.href === "/"
              ? pathname === "/" || pathname?.startsWith("/pool/")
              : pathname === tab.href;
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-col items-center justify-center gap-1 flex-1 py-1.5 rounded-xl transition-colors ${
                active
                  ? "text-emerald-600 font-semibold"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? "stroke-[2.5]" : ""}`} />
              <span className="text-[11px] leading-none">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
