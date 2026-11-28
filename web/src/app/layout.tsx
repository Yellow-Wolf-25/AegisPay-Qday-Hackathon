import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AegisPay — Guardrailed AI x402 Payments & Private Stealth Vault on QDay Aevum",
  description:
    "Autonomous tUSD8 accounts payable with on-chain PolicyVault guardrails, Confirmation of Payee, ERC-5564 private stealth receiving, and Read-Only Auditor View Keys on QDay Aevum.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
