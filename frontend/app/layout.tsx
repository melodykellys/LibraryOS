import type { Metadata } from "next";
import { Providers } from "@/components/providers";
// @ts-expect-error CSS is loaded by Next.js and has no TypeScript declarations.
import "./globals.css";

export const metadata: Metadata = {
  title: "StudyOS Library",
  description: "A shared library for exam question banks and syllabus files.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
