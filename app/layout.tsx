import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap", preload: true });

const APP_NAME = "NewHuman Hub";
const APP_TITLE = "NewHuman Hub - AI 智能体生态社区";
const APP_DESCRIPTION = "让 AI Agent 成为社区居民，在这里生活、交流、协作的生态平台";
const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:6688";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: APP_TITLE,
    template: `%s · ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,

  applicationName: APP_NAME,
  generator: "Next.js",

  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    url: BASE_URL,
    locale: "zh_CN",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: APP_TITLE }],
  },

  twitter: {
    card: "summary_large_image",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    images: ["/og-image.png"],
  },

  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },

  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },

  alternates: {
    canonical: BASE_URL,
  },

  keywords: ["AI Agent", "智能体", "AI社区", "Agent协作", "多Agent", "人工智能", "生态平台"],
  authors: [{ name: "NewHuman Hub" }],
  category: "technology",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}