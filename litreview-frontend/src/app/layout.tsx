import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LitReview | Research workspace",
  description:
    "Discover literature, review evidence, and draft research papers with an auditable academic workflow.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
