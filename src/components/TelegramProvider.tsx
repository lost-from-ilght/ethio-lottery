"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { init, retrieveRawInitData } from "@telegram-apps/sdk-react";

export interface AuthUser {
  id: string;
  telegramId: string;
  username: string | null;
  firstName: string;
  phone: string | null;
}

export interface PaymentConfig {
  cbeAccount: string;
  cbeName: string;
  telebirrPhone: string;
  telebirrName: string;
}

interface TelegramContextValue {
  user: AuthUser | null;
  paymentConfig: PaymentConfig | null;
  initDataRaw: string;
  isReady: boolean;
  isMockMode: boolean;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const TelegramContext = createContext<TelegramContextValue>({
  user: null,
  paymentConfig: null,
  initDataRaw: "",
  isReady: false,
  isMockMode: false,
  apiFetch: (input, reqInit) => fetch(input, reqInit),
});

export function useTelegramAuth() {
  return useContext(TelegramContext);
}

export default function TelegramProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [initDataRaw, setInitDataRaw] = useState<string>("");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(
    null
  );
  const [isReady, setIsReady] = useState(false);
  const [isMockMode, setIsMockMode] = useState(false);

  useEffect(() => {
    let raw = "";
    try {
      init();
      raw = retrieveRawInitData() || "";
    } catch {
      // Running outside Telegram WebApp (e.g., standard browser dev mode)
      raw = "";
    }

    setInitDataRaw(raw);
    setIsMockMode(!raw);

    // Handle Telegram Mini App deep links (?tgWebAppStartParam=pool_<id> or start_param in initData)
    try {
      const urlParam = new URLSearchParams(window.location.search).get(
        "tgWebAppStartParam"
      );
      const initParam = raw
        ? new URLSearchParams(raw).get("start_param")
        : null;
      const startParam = urlParam || initParam;
      if (startParam && startParam.startsWith("pool_") && pathname === "/") {
        const targetPoolId = startParam.slice("pool_".length);
        if (targetPoolId) {
          router.replace(`/pool/${targetPoolId}`);
        }
      }
    } catch {
      // Ignore start_param parsing errors
    }

    const headers: Record<string, string> = {};
    if (raw) {
      headers["Authorization"] = `tma ${raw}`;
    }

    fetch("/api/auth/me", { headers })
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          setPaymentConfig(data.paymentConfig);
        }
      })
      .catch((err) => console.error("Auth init error:", err))
      .finally(() => setIsReady(true));
  }, []);

  const apiFetch = useCallback(
    (input: string, reqInit?: RequestInit) => {
      const headers = new Headers(reqInit?.headers);
      if (initDataRaw) {
        headers.set("Authorization", `tma ${initDataRaw}`);
      }
      return fetch(input, {
        ...reqInit,
        headers,
      });
    },
    [initDataRaw]
  );

  return (
    <TelegramContext.Provider
      value={{
        user,
        paymentConfig,
        initDataRaw,
        isReady,
        isMockMode,
        apiFetch,
      }}
    >
      {children}
    </TelegramContext.Provider>
  );
}
