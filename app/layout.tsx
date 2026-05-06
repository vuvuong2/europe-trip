import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Europe Trip Money",
  description: "Split expenses across the 7-person Europe trip.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
