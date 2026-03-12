import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { QueryProvider } from "@/components/providers/query-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Columbus Police Helicopter Tracker - Real-time Alerts",
  description: "Track Columbus Police helicopters in real-time and receive proximity alerts when aircraft are near your location. Monitors N551CP, N552CP, N553CP, N556CP, N557CP, N559CP.",
  keywords: ["Columbus Police", "helicopter tracker", "aircraft tracking", "flight radar", "proximity alerts", "Ohio aviation", "police helicopter"],
  authors: [{ name: "Z.ai Team" }],
  icons: {
    icon: "/helicopter-icon.png",
  },
  openGraph: {
    title: "Columbus Police Helicopter Tracker",
    description: "Real-time Columbus Police helicopter tracking with proximity alerts",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Columbus Police Helicopter Tracker",
    description: "Real-time Columbus Police helicopter tracking with proximity alerts",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
          crossOrigin=""
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <QueryProvider>
          {children}
          <Toaster />
        </QueryProvider>
      </body>
    </html>
  );
}
