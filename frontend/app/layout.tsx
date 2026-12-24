import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import logo from "@/assets/studyos.png";
import "./globals.css";

export const metadata: Metadata = {
  title: "StudyOS Library",
  description: "A shared library for exam question banks and syllabus files.",
  icons: {
    icon: logo.src,
    apple: logo.src,
  },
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
