"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Copy, QrCode, Settings } from "lucide-react";
import { formatINR } from "@/lib/ledger";
import { isValidUpiId, upiLink } from "@/lib/upi";
import { toast } from "./toast";

/** Scannable UPI QR for the outstanding amount, generated in the browser (no server, no key). */
export function UpiQr({ upiId, shopName, amountPaise, t }: { upiId: string; shopName: string; amountPaise: number; t: (hi: string, en: string, short?: boolean) => string }) {
  const valid = isValidUpiId(upiId);
  const link = valid && amountPaise > 0 ? upiLink({ upiId, payeeName: shopName, amountPaise }) : null;
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!link) { setSrc(null); return; }
    QRCode.toDataURL(link, { margin: 1, width: 440, errorCorrectionLevel: "M", color: { dark: "#1f3b2c", light: "#fffdf8" } })
      .then((u) => alive && setSrc(u))
      .catch(() => alive && setSrc(null));
    return () => { alive = false; };
  }, [link]);

  if (!valid)
    return (
      <div className="card flex items-start gap-3 p-5" data-testid="upi-missing">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-soft text-amber-ink"><QrCode className="h-5 w-5" /></span>
        <div className="min-w-0">
          <div className="font-semibold text-ink">{t("UPI se paise lein", "Collect by UPI")}</div>
          <p className="mt-0.5 text-[15px] text-muted">{t("Apna UPI ID ek baar jodiye — phir har grahak ke liye QR aur reminder mein pay link.", "Add your UPI ID once to get a QR here and a pay link in every reminder.")}</p>
          <Link href="/app/settings#upi" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-forest px-4 text-[15px] font-semibold text-ivory" data-testid="upi-add"><Settings className="h-4 w-4" /> {t("UPI ID jodein", "Add UPI ID")}</Link>
        </div>
      </div>
    );
  if (!link) return null;
  return (
    <div className="card p-5" data-testid="upi-card">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="kicker text-muted">{t("UPI se chukayein", "Scan to pay", true)}</div>
          <div className="money mt-1 text-[28px] text-forest">{formatINR(amountPaise)}</div>
          <div className="text-[14px] text-muted">{upiId}</div>
        </div>
        <div className="rounded-2xl bg-paper p-2 ring-1 ring-forest/10">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={`UPI QR code for ${formatINR(amountPaise)} to ${upiId}`} width={148} height={148} className="h-[148px] w-[148px]" data-testid="upi-qr" />
          ) : (
            <div className="skeleton h-[148px] w-[148px]" />
          )}
        </div>
      </div>
      <div className="no-print mt-3 flex flex-wrap gap-2">
        <a href={link} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-mint px-4 text-[14.5px] font-semibold text-forest" data-testid="upi-link">{t("UPI app kholo", "Open UPI app", true)}</a>
        <button onClick={() => navigator.clipboard?.writeText(link).then(() => toast(t("UPI link copy ho gaya", "UPI link copied")))} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/15 px-4 text-[14.5px] font-semibold text-forest"><Copy className="h-4 w-4" /> {t("Link copy", "Copy link", true)}</button>
      </div>
    </div>
  );
}
