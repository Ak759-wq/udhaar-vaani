import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans, Noto_Sans_Devanagari, Noto_Sans_Tamil } from "next/font/google";
import "./globals.css";

// Display: Fraunces (soft, optical sizes, real italic for accent words). UI/body: Plus Jakarta Sans.
// Indic scripts: Noto Sans Devanagari (Hindi, Marathi, Bhojpuri) and Noto Sans Tamil sit in the stack
// and only download when a glyph from that script is on screen (unicode-range).
const display = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz", "SOFT"], variable: "--font-fraunces", display: "swap" });
const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const deva = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-deva", display: "swap", preload: false });
const tamil = Noto_Sans_Tamil({ subsets: ["tamil"], variable: "--font-tamil", display: "swap", preload: false });

export const metadata: Metadata = {
  title: "Udhaar Vaani — Your Voice-Powered Khata Assistant",
  description: "Bolo, aur khata likh gaya. A voice-first credit ledger for Indian kirana shopkeepers — powered by Google Gemini speech-to-text. Record udhaar, check balances, collect by UPI and send polite reminders in Hindi, Bhojpuri, Marathi, Tamil and English.",
  applicationName: "Udhaar Vaani",
  appleWebApp: { capable: true, title: "Udhaar Vaani", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#1f3b2c", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi-Latn" className={`${display.variable} ${sans.variable} ${deva.variable} ${tamil.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
