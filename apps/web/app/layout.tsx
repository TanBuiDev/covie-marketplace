import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter } from "next/font/google";
import { THEME_INIT_SCRIPT } from "@/lib/theme/theme-provider";
import { Providers } from "./providers";
import "./design-tokens.css";
import "./globals.css";
import "./buyer-desktop.css";
import "./buyer-trust.css";

const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "CoVie",
  description: "Marketplace gần bạn",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className={inter.variable}>
        <a href="#main-content" className="covie-skip-link">
          Chuyển đến nội dung chính
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
