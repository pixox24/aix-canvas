import type { Metadata } from "next";
import { Inter } from "next/font/google";
import AppToaster from "@/components/layout/AppToaster";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Aix画布 - 独立节点画布工作台",
  description: "Local-First AI 节点画布工作台",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" className="dark">
      <body className={`${inter.variable} bg-base text-primary antialiased`}>
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
