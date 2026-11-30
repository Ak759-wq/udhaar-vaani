import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Inter } from "next/font/google";
import "./globals.css";

const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument", display: "swap" });
const sans = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Udhaar Vaani — Your Voice-Powered Khata Assistant",
  description: "Bolo, aur khata likh gaya. A voice-first credit ledger for Indian kirana shopkeepers — powered by Google Gemini speech-to-text. Record udhaar, check balances and send polite reminders in Hindi, Bhojpuri, Marathi, Tamil and English.",
};

export const viewport: Viewport = { themeColor: "#1f3b2c", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi-Latn" className={`${serif.variable} ${sans.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
