import type { Metadata, Viewport } from "next";
import "./globals.css";
import { TelegramProviderWrapper } from "@/components/TelegramProviderWrapper";
import { I18nProvider } from "@/components/I18nProvider";
import { BottomNav } from "@/components/BottomNav";

export const metadata: Metadata = {
  title: "ኢትዮ ሎተሪ | Ethio Lottery",
  description:
    "የተረጋገጡ የሲቢኢ እና ቴሌብር የሎተሪ ዕጣዎች — Transparent Ethiopian lottery pools.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans min-h-screen bg-slate-50 text-slate-900">
        <I18nProvider>
          <TelegramProviderWrapper>
            {children}
            <BottomNav />
          </TelegramProviderWrapper>
        </I18nProvider>
      </body>
    </html>
  );
}
