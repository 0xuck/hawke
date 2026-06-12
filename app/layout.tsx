import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter, Sansation, DM_Mono } from "next/font/google";
import "./globals.css";

// Inter is the redesign's primary typeface (matches the Figma design system).
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Sansation: display/heading + the Hawke wordmark. DM Mono: the code-stream visual.
const sansation = Sansation({
  variable: "--font-sansation",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const dmMono = DM_Mono({
  variable: "--font-dm-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = "https://hawke-app.xyz";
const SITE_TITLE = "Hawke — AI-Powered Landing Page Audit";
const SITE_DESCRIPTION =
  "Hawke analyzes any landing page and scores its UI/UX, content, and AI visibility — turning an expert audit into clear, actionable fixes in seconds.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    // Per-route titles flow through this template, so `title: "X"` in a child
    // route renders as `Hawke — X` in the <title> tag.
    template: "Hawke — %s",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    type: "website",
    siteName: "Hawke",
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${sansation.variable} ${dmMono.variable} ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
