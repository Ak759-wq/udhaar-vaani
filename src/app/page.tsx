import Link from "next/link";
import Image from "next/image";
import { ArrowRight, AudioLines, BellRing, CheckCheck, FileAudio, Languages, Mic, Play, ShieldCheck, Sparkles, Wallet, MessagesSquare, Cpu } from "lucide-react";
import { Logo } from "@/components/Logo";

function FloatCard({ className, rot, children, delay = "a" }: { className: string; rot: number; children: React.ReactNode; delay?: "a" | "b" }) {
  return (
    <div className={`absolute ${className} ${delay === "a" ? "float-a" : "float-b"}`} style={{ ["--r" as string]: `${rot}deg`, transform: `rotate(${rot}deg)` }}>
      <div className="rounded-[18px] border border-forest/10 bg-[#fffdf8]/95 p-4 shadow-[var(--shadow-float)] backdrop-blur">{children}</div>
    </div>
  );
}

const Kicker = ({ dot = "#4f7a5a", children }: { dot?: string; children: React.ReactNode }) => (
  <div className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-muted">
    <span className="h-2 w-2 rounded-full" style={{ background: dot }} /> {children}
  </div>
);

export default function Landing() {
  return (
    <div className="bg-ivory text-ink">
      {/* NAV */}
      <header className="relative z-20 border-b border-forest/8">
        <div className="mx-auto flex h-[76px] max-w-[1240px] items-center justify-between px-5 md:px-8">
          <Logo />
          <nav className="hidden items-center gap-9 font-serif text-[18px] text-ink/80 lg:flex" aria-label="Sections">
            <a href="#how" className="hover:text-forest">Kaise kaam karta hai</a>
            <a href="#features" className="hover:text-forest">Features</a>
            <a href="#bhasha" className="hover:text-forest">Bhashayein</a>
            <a href="#impact" className="hover:text-forest">Impact</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link href="/app/dashboard" className="hidden min-h-11 items-center rounded-full border border-forest/15 bg-white/70 px-5 font-serif text-[17px] hover:bg-white sm:flex">Khata dekhein</Link>
            <Link href="/app" className="flex min-h-11 items-center rounded-full bg-forest px-5 font-serif text-[17px] text-ivory hover:bg-forest-2" data-testid="nav-cta">Bolkar shuru karein</Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-5 pb-[220px] pt-12 md:px-8 md:pb-[300px] md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-6">
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-forest/10 bg-mint-2/80 py-1.5 pl-1.5 pr-4 shadow-[0_1px_0_rgba(255,255,255,0.8)_inset]">
              <span className="rounded-full bg-mint px-3 py-0.5 font-serif text-[16px] text-forest">New</span>
              <span className="font-serif text-[17px] text-ink/85">Voice-first khata for Bharat</span>
              <Sparkles className="h-4 w-4 text-amber" aria-hidden />
            </div>
            <h1 className="mt-7 font-serif text-[64px] leading-[0.95] tracking-[-0.02em] text-ink sm:text-[84px] lg:text-[96px]">
              Bolo, aur khata <em className="text-leaf">likh gaya.</em>
            </h1>
            <p className="mt-6 max-w-[540px] font-serif text-[22px] leading-[1.35] text-ink/70 md:text-[24px]">
              Speak udhaar in Hindi, Bhojpuri, Marathi, Tamil or English. Udhaar Vaani listens with Google Gemini speech-to-text, confirms every rupee, and sends polite reminders — so collecting feels as easy as recording.
            </p>
            <div className="mt-9 flex flex-wrap gap-3.5">
              <Link href="/app" className="flex min-h-14 items-center gap-3 rounded-2xl bg-forest px-7 font-serif text-[21px] text-ivory shadow-[0_14px_30px_-12px_rgba(31,59,44,0.6)] hover:bg-forest-2" data-testid="hero-cta">
                <Mic className="h-5 w-5" /> Bolkar shuru karein <ArrowRight className="h-5 w-5" />
              </Link>
              <a href="#how" className="flex min-h-14 items-center gap-3 rounded-2xl border border-forest/15 bg-white/80 px-7 font-serif text-[21px] text-ink hover:bg-white">
                <Play className="h-4 w-4 fill-current" /> See how it works
              </a>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-7 gap-y-2 font-serif text-[18px] text-ink/75">
              <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-leaf" /> Google Gemini speech-to-text</li>
              <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber" /> Har entry confirm</li>
              <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-leaf" /> 5 bhashayein</li>
            </ul>
          </div>

          {/* floating cards */}
          <div className="relative z-10 mx-auto h-[470px] w-full max-w-[560px] lg:h-[520px]" aria-label="Product preview">
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 560 520" fill="none" aria-hidden preserveAspectRatio="none">
              <path className="dash-move" d="M300 255 C 340 300, 360 330, 330 372" stroke="#7d9a84" strokeWidth="1.6" strokeDasharray="5 7" />
              <path className="dash-move" d="M300 255 C 380 240, 430 200, 470 150" stroke="#7d9a84" strokeWidth="1.6" strokeDasharray="5 7" />
              <path className="dash-move" d="M300 255 C 380 290, 450 330, 470 400" stroke="#7d9a84" strokeWidth="1.6" strokeDasharray="5 7" />
              <path className="dash-move" d="M300 255 C 230 280, 170 290, 140 300" stroke="#7d9a84" strokeWidth="1.6" strokeDasharray="5 7" />
              <circle cx="300" cy="255" r="9" fill="#7d9a84" opacity="0.85" />
              <circle cx="300" cy="255" r="16" fill="#7d9a84" opacity="0.18" />
            </svg>

            <FloatCard className="left-[4%] top-[6%] w-[300px] sm:w-[330px]" rot={-2}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mint-2 text-forest"><Wallet className="h-5 w-5" /></span>
                  <div>
                    <Kicker>Udhaar</Kicker>
                    <div className="font-serif text-[22px] leading-tight text-ink">Sharma ji</div>
                  </div>
                </div>
                <span className="rounded-full bg-mint px-2.5 py-1 text-[12px] font-medium text-forest">Confirmed</span>
              </div>
              <div className="mt-3 font-serif text-[44px] leading-none text-forest">₹2,400</div>
              <p className="mt-2 text-[14px] text-ink/70">&ldquo;Sharma ji ka do hazaar chaar sau udhaar hai.&rdquo;</p>
              <div className="mt-3 flex gap-2 text-[12px]">
                <span className="rounded-full bg-cream px-2.5 py-1 text-ink/70">Haan ✓</span>
                <span className="rounded-full bg-cream px-2.5 py-1 text-ink/70">Balance spoken</span>
              </div>
            </FloatCard>

            <FloatCard className="right-[0%] top-[18%] w-[210px]" rot={4} delay="b">
              <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-mint-2 text-forest"><AudioLines className="h-4 w-4" /></span><Kicker>Gemini · hi</Kicker></div>
              <div className="mt-2 font-serif text-[18px] leading-tight">Hinglish heard clearly</div>
              <div className="mt-2.5 h-1.5 rounded-full bg-sand"><div className="h-full w-[92%] rounded-full bg-leaf" /></div>
            </FloatCard>

            <FloatCard className="left-[0%] top-[55%] w-[220px]" rot={-5}>
              <Kicker dot="#d9a521">Reminder · Hindi</Kicker>
              <p className="mt-1.5 text-[14px] leading-snug text-ink/80">&ldquo;Namaste Sharma ji! Jab suvidha ho…&rdquo;</p>
              <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 text-[12px] text-forest"><CheckCheck className="h-3.5 w-3.5" /> sent</div>
            </FloatCard>

            <FloatCard className="left-[38%] top-[68%] w-[250px]" rot={3} delay="b">
              <div className="flex items-center justify-between"><Kicker dot="#d9a521">Payment claim</Kicker><span className="text-[12px] font-medium text-[#8a6410]">verify</span></div>
              <div className="mt-1 font-serif text-[20px] leading-tight">&ldquo;Maine aath sau de diye&rdquo;</div>
              <div className="mt-2 flex items-center gap-2 text-[13px] text-ink/70"><span className="line-through">₹2,400</span> → <b className="text-forest">₹1,600</b> <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[11px]">pending</span></div>
            </FloatCard>
          </div>
        </div>

        {/* watercolor kirana street */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[260px] md:h-[400px]" aria-hidden>
          <Image src="/kirana-street.webp" alt="" fill priority sizes="100vw" className="object-cover object-bottom" style={{ maskImage: "linear-gradient(to bottom, transparent 0%, black 38%, black 80%, transparent 100%)", WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 38%, black 80%, transparent 100%)" }} />
        </div>
      </section>

      {/* HOW */}
      <section id="how" className="paper border-y border-forest/8 py-20 md:py-28">
        <div className="mx-auto max-w-[1180px] px-5 md:px-8">
          <p className="font-serif text-[20px] italic text-leaf">Speak it. Understand it. Confirm it. Done.</p>
          <h2 className="mt-2 max-w-3xl font-serif text-[46px] leading-[1.02] text-ink md:text-[60px]">Ek baat-cheet, <em className="text-leaf">poora hisaab.</em></h2>
          <ol className="mt-12 grid gap-5 md:grid-cols-4">
            {[
              { icon: Mic, t: "Boliye", e: "Speak", d: "“Sharma ji ka do hazaar chaar sau udhaar hai.” Mic dabaiye — bas." },
              { icon: FileAudio, t: "Gemini sunta hai", e: "Transcribe", d: "Google Gemini speech-to-text turns Hindi, Hinglish, Bhojpuri, Marathi or Tamil speech into text, with language detection. OpenAI Whisper works as an optional alternative engine." },
              { icon: ShieldCheck, t: "Aap confirm karte hain", e: "Confirm", d: "“Sharma ji ke khate mein ₹2,400 jod doon?” Haan ya nahi — bolkar ya tap karke." },
              { icon: CheckCheck, t: "Khata update", e: "Done", d: "Entry saved in paise-accurate ledger and the new balance is read aloud." },
            ].map((s, i) => (
              <li key={s.t} className="card relative p-6">
                <span className="absolute right-5 top-4 font-serif text-[44px] leading-none text-forest/10">0{i + 1}</span>
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest text-ivory"><s.icon className="h-5 w-5" /></span>
                <h3 className="mt-5 font-serif text-[26px] leading-tight text-forest">{s.t}</h3>
                <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">{s.e}</div>
                <p className="mt-3 text-[15.5px] leading-relaxed text-ink/75">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="py-20 md:py-28">
        <div className="mx-auto max-w-[1180px] px-5 md:px-8">
          <h2 className="max-w-3xl font-serif text-[46px] leading-[1.02] md:text-[60px]">Udhaar maangna ab <em className="text-leaf">sharmindagi nahi.</em></h2>
          <p className="mt-4 max-w-2xl text-[18px] text-muted">Built for kirana owners in Indore, Patna, Coimbatore and Nashik — big type, big buttons, no forms, no jargon.</p>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              { icon: Wallet, t: "Udhaar & jama by voice", d: "Credit and payments understood from natural Hinglish — dedh sau, dhai hazaar, saade teen sau, ₹2,400 or २४००." },
              { icon: BellRing, t: "Pyaar bhare reminders", d: "Polite, culturally warm messages in the customer’s own language. Hear it, tweak it by voice, approve, send on WhatsApp." },
              { icon: MessagesSquare, t: "Customer voice replies", d: "“Maine aath sau de diye” becomes a pending claim: Previous ₹2,400 → Proposed ₹1,600. Saved only after you verify." },
              { icon: ShieldCheck, t: "Never guesses money", d: "AI amounts are cross-checked by a deterministic number parser. Unsure? It asks: “Aapne ₹800 kaha ya ₹1,800?”" },
              { icon: Languages, t: "Do bhashayein, do log", d: "Separate language for you and for each customer — Hindi, Bhojpuri, Marathi, Tamil, English." },
              { icon: Cpu, t: "Free key, nothing to download", d: "One free Google AI Studio key powers voice — no model download on the phone, works on low-end Android. Keys stay on the server; the khata stays on your device." },
            ].map((f) => (
              <div key={f.t} className="card p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-mint text-forest"><f.icon className="h-5 w-5" /></span>
                <h3 className="mt-5 font-serif text-[26px] leading-tight text-forest">{f.t}</h3>
                <p className="mt-2 text-[15.5px] leading-relaxed text-ink/75">{f.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LANGUAGES */}
      <section id="bhasha" className="border-y border-forest/8 bg-forest py-16 text-ivory">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-8 px-5 md:flex-row md:items-center md:justify-between md:px-8">
          <h2 className="font-serif text-[40px] leading-tight md:text-[52px]">Aapki zubaan, <em className="text-mint">aapka khata.</em></h2>
          <ul className="flex flex-wrap gap-3">
            {["हिंदी", "भोजपुरी", "मराठी", "தமிழ்", "English", "Hinglish"].map((l) => (
              <li key={l} className="rounded-full border border-mint/30 bg-white/5 px-5 py-2.5 text-[20px]">{l}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* IMPACT */}
      <section id="impact" className="paper py-20 md:py-28">
        <div className="mx-auto max-w-[1180px] px-5 md:px-8">
          <h2 className="font-serif text-[46px] leading-[1.02] md:text-[60px]">Pilot ka <em className="text-leaf">lakshya.</em></h2>
          <p className="mt-3 max-w-2xl text-[18px] text-muted">How we will know it works — targets for our first pilot in tier-2 and tier-3 cities.</p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["20", "kirana shops onboarded"],
              ["200–500", "customers reached"],
              ["80%", "voice transactions completed"],
              ["30%", "less bookkeeping time"],
            ].map(([n, l]) => (
              <div key={l} className="card p-6">
                <div className="font-serif text-[56px] leading-none text-forest">{n}</div>
                <div className="mt-2 text-[16px] text-ink/75">{l}</div>
              </div>
            ))}
          </div>
          <div className="card mt-10 flex flex-col items-start gap-5 p-8 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="font-serif text-[34px] leading-tight text-forest">Aaj ka pehla udhaar, <em className="text-leaf">bolkar likhiye.</em></h3>
              <p className="mt-1 text-muted">No sign-up. Works with no API key. Try the demo khata in one tap.</p>
            </div>
            <Link href="/app" className="flex min-h-14 items-center gap-3 rounded-2xl bg-forest px-7 font-serif text-[21px] text-ivory hover:bg-forest-2"><Mic className="h-5 w-5" /> Open Udhaar Vaani</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-forest/8 py-10">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-3 px-5 text-[14px] text-muted md:flex-row md:items-center md:justify-between md:px-8">
          <Logo />
          <p>Built for the Scaler × Wispr Flow “India Runs on Voice” hackathon · Speech by Google Gemini (OpenAI Whisper optional).</p>
        </div>
      </footer>
    </div>
  );
}
