"use client";

import dynamic from "next/dynamic";
import React from "react";

const TelegramProviderClient = dynamic(() => import("./TelegramProvider"), {
  ssr: false,
});

export function TelegramProviderWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  return <TelegramProviderClient>{children}</TelegramProviderClient>;
}
