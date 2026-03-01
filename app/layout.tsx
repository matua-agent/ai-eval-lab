import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Eval Lab — Test your prompts systematically",
  description: "An interactive tool to evaluate LLM prompts against multiple test cases with scoring and fix suggestions",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
