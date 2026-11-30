import Link from "next/link";

export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="10" fill="#1f3b2c" />
      <path d="M11 9.5v7a5 5 0 0 0 10 0v-7" stroke="#dcebdc" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M16 21.5v3.5M12.5 25h7" stroke="#dcebdc" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="24.5" cy="8" r="2.2" fill="#d9a521" />
    </svg>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-xl" aria-label="Udhaar Vaani home">
      <LogoMark />
      <span className="font-serif text-[25px] leading-none text-forest whitespace-nowrap">
        Udhaar <span className="italic text-leaf">Vaani</span>
      </span>
    </Link>
  );
}
