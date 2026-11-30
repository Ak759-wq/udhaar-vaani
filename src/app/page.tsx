import Link from "next/link";
import Image from "next/image";
import { ArrowRight, AudioLines, BellRing, CalendarClock, CheckCheck, FileText, Languages, Mic, Play, QrCode, ShieldCheck, Undo2, Wallet, MessagesSquare, WifiOff, Sun } from "lucide-react";
import { Logo } from "@/components/Logo";

function FloatCard({ className, rot, children, delay = "a" }: { className: string; rot: number; children: React.ReactNode; delay?: "a" | "b" }) {
  return (
    <div className={`absolute ${className} ${delay === "a" ? "float-a" : "float-b"}`} style={{ ["--r" as string]: `${rot}deg`, transform: `rotate(${rot}deg)` }}>
      <div className="rounded-[18px] border border-forest/10 bg-[#fffdf8]/95 p-4 shadow-[var(--shadow-float)] backdrop-blur">{children}</div>
    </div>
  );
}

const Kicker = ({ dot = "#4f7a5a", children }: { dot?: string; children: React.ReactNode }) => (
  <div className="kicker flex items-center gap-2 text-[11.5px] text-muted">
    <span className="h-2 w-2 rounded-full" style={{ background: dot }} /> {children}
  </div>
);

export default function Landing() {
  return (
    <div className="bg-ivory text-ink">
      {/* NAV */}
      <header className="relative z-20 border-b border-forest/8">
        <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between gap-4 px-5 md:px-8">
          <Logo />
          <nav className="hidden items-center gap-8 text-[15.5px] font-semibold text-ink/75 lg:flex" aria-label="Sections">
            <a href="#demo" className="hover:text-forest">Demo</a>
            <a href="#features" className="hover:text-forest">Features</a>
            <a href="#bhasha" className="hover:text-forest">Bhashayein</a>
            <a href="#impact" className="hover:text-forest">Impact</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link href="/app/dashboard" className="hidden min-h-11 items-center whitespace-nowrap rounded-full border border-forest/15 bg-white/70 px-5 text-[15px] font-semibold hover:bg-white sm:flex">Khata dekhein</Link>
            <Link href="/app" className="flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full bg-forest px-5 text-[15px] font-semibold text-ivory hover:bg-forest-2" data-testid="nav-cta"><Mic className="h-4 w-4" /> <span className="sm:hidden">Bolo</span><span className="hidden sm:inline">Bolkar shuru karein</span></Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-[1240px] gap-8 px-5 pb-[200px] pt-10 md:px-8 md:pb-[250px] md:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-6">
          <div className="relative z-10">
            <div className="rise inline-flex items-center gap-2.5 rounded-full border border-forest/10 bg-mint-2/90 py-1.5 pl-1.5 pr-4">
              <span className="rounded-full bg-forest px-3 py-0.5 text-[13px] font-bold text-ivory">New</span>
              <span className="text-[15px] font-semibold text-ink/85">UPI collect, undo &amp; aaj ka hisaab — by voice</span>
            </div>
            <h1 className="rise rise-1 mt-6 font-serif text-[50px] leading-[0.98] text-ink sm:text-[76px] lg:text-[88px]">
              Bolo, aur khata <em className="text-leaf">likh gaya.</em>
            </h1>
            <p className="rise rise-2 mt-5 max-w-[540px] text-[19px] leading-[1.55] text-ink/75 md:text-[20px]">
              Speak udhaar in Hindi, Bhojpuri, Marathi, Tamil or English. Udhaar Vaani hears it with Google Gemini, confirms every rupee, and collects politely — with a UPI link in every reminder.
            </p>
            <div className="rise rise-3 mt-8 flex flex-wrap gap-3">
              <Link href="/app" className="flex min-h-14 items-center gap-3 rounded-2xl bg-forest px-7 text-[18px] font-bold text-ivory shadow-[0_14px_30px_-12px_rgba(31,59,44,0.6)] hover:bg-forest-2" data-testid="hero-cta">
                <Mic className="h-5 w-5" /> Bolkar shuru karein <ArrowRight className="h-5 w-5" />
              </Link>
              <a href="#demo" className="flex min-h-14 items-center gap-3 rounded-2xl border border-forest/15 bg-white/80 px-7 text-[18px] font-semibold text-ink hover:bg-white">
                <Play className="h-4 w-4 fill-current" /> 30-second demo
              </a>
            </div>
            <ul className="rise rise-4 mt-7 flex flex-wrap gap-x-6 gap-y-2 text-[15.5px] font-medium text-ink/75">
              <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-leaf" /> Google Gemini speech-to-text</li>
              <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber" /> Har entry confirm</li>
              <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-leaf" /> Offline bhi khulta hai</li>
            </ul>
          </div>

          {/* floating cards */}
          <div className="relative z-10 mx-auto h-[440px] w-full max-w-[560px] lg:h-[500px]" aria-label="Product preview">
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 560 520" fill="none" aria-hidden preserveAspectRatio="none">
              <path className="dash-move" d="M300 255 C 340 300, 360 330, 330 372" stroke="#7d9a84" strokeWidth="1.6" strokeDasharray="5 7" />
              <path className="dash-move" d="M300 255 C 380 240, 430 200, 470 150" stroke="#7d9a84" strokeWidth="1.6" strokeDasharray="5 7" />
              <path className="dash-move" d="M300 255 C 230 280, 170 290, 140 300" stroke="#7d9a84" strokeWidth="1.6" strokeDasharray="5 7" />
              <circle cx="300" cy="255" r="9" fill="#7d9a84" opacity="0.85" />
              <circle cx="300" cy="255" r="16" fill="#7d9a84" opacity="0.18" />
            </svg>

            <FloatCard className="left-[3%] top-[5%] w-[292px] sm:w-[326px]" rot={-2}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mint-2 text-forest"><Wallet className="h-5 w-5" /></span>
                  <div>
                    <Kicker>Udhaar</Kicker>
                    <div className="text-[19px] font-bold leading-tight text-ink">Sharma ji</div>
                  </div>
                </div>
                <span className="rounded-full bg-mint px-2.5 py-1 text-[12px] font-bold text-forest">Confirmed</span>
              </div>
              <div className="money mt-3 text-[42px] leading-none text-forest">₹2,400</div>
              <p className="mt-2 text-[14px] text-ink/75">&ldquo;Sharma ji ka do hazaar chaar sau udhaar hai.&rdquo;</p>
              <div className="mt-3 flex gap-2 text-[12px] font-semibold">
                <span className="rounded-full bg-cream px-2.5 py-1 text-ink/70">Haan ✓</span>
                <span className="rounded-full bg-amber-soft px-2.5 py-1 text-amber-ink">15 Dec tak</span>
              </div>
            </FloatCard>

            <FloatCard className="right-[0%] top-[17%] w-[200px]" rot={4} delay="b">
              <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-mint-2 text-forest"><QrCode className="h-4 w-4" /></span><Kicker>UPI collect</Kicker></div>
              <div className="mt-2 text-[16px] font-bold leading-tight">Pay link in every reminder</div>
              <div className="money mt-1 text-[22px] text-forest">₹1,600</div>
            </FloatCard>

            <FloatCard className="left-[0%] top-[57%] w-[214px]" rot={-5}>
              <Kicker dot="#d9a521">Aaj ka hisaab</Kicker>
              <div className="mt-1.5 flex items-baseline justify-between text-[14px] text-ink/75"><span>Udhaar</span><b className="money text-ink">₹3,180</b></div>
              <div className="flex items-baseline justify-between text-[14px] text-ink/75"><span>Mila</span><b className="money text-forest">₹1,200</b></div>
            </FloatCard>

            <FloatCard className="left-[38%] top-[68%] w-[246px]" rot={3} delay="b">
              <div className="flex items-center justify-between"><Kicker dot="#d9a521">Payment claim</Kicker><span className="text-[12px] font-bold text-amber-ink">verify</span></div>
              <div className="mt-1 font-serif text-[19px] leading-tight">&ldquo;Maine aath sau de diye&rdquo;</div>
              <div className="mt-2 flex items-center gap-2 text-[13px] text-ink/75"><span className="money line-through">₹2,400</span> → <b className="money text-forest">₹1,600</b> <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-semibold">pending</span></div>
            </FloatCard>
          </div>
        </div>

        {/* watercolor kirana street */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[240px] md:h-[360px]" aria-hidden>
          <Image src="/kirana-street.webp" alt="" fill priority sizes="100vw" className="object-cover object-bottom" style={{ maskImage: "linear-gradient(to bottom, transparent 0%, black 38%, black 80%, transparent 100%)", WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 38%, black 80%, transparent 100%)" }} />
        </div>
      </section>

      {/* LIVE DEMO STRIP */}
      <section id="demo" className="paper border-y border-forest/8 py-16 md:py-24">
        <div className="mx-auto max-w-[1180px] px-5 md:px-8">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="kicker text-leaf">Live demo in 30 seconds</p>
              <h2 className="mt-2 max-w-3xl font-serif text-[40px] leading-[1.04] text-ink md:text-[56px]">Chaar kaam, <em className="text-leaf">sirf bolkar.</em></h2>
            </div>
            <Link href="/app" className="flex min-h-12 items-center gap-2 rounded-full bg-forest px-5 text-[15.5px] font-semibold text-ivory hover:bg-forest-2">Try the demo khata <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="demo-strip">
            {[
              { icon: Wallet, n: "0:05", t: "Udhaar likho", say: "Sharma ji ka do hazaar chaar sau udhaar hai", out: "₹2,400 jod doon? → Haan → saved" },
              { icon: Sun, n: "0:12", t: "Aaj ka hisaab", say: "Aaj ka hisaab batao", out: "Udhaar, collection, top 3 dues — spoken" },
              { icon: BellRing, n: "0:20", t: "Reminder + UPI", say: "Sharma ji ko yaad dila do", out: "Polite message in her language + pay link" },
              { icon: Undo2, n: "0:28", t: "Galti? Undo", say: "Galti ho gayi", out: "Last entry shown → Haan → reversed" },
            ].map((s, i) => (
              <li key={s.t} className="card relative flex flex-col p-5">
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest text-ivory"><s.icon className="h-5 w-5" /></span>
                  <span className="money rounded-full bg-cream px-2.5 py-1 text-[12.5px] text-muted">{s.n}</span>
                </div>
                <div className="kicker mt-4 text-muted">Step {i + 1}</div>
                <h3 className="mt-1 font-serif text-[24px] leading-tight text-forest">{s.t}</h3>
                <p className="mt-3 rounded-2xl rounded-bl-md bg-forest/95 px-3.5 py-2.5 text-[15px] font-medium leading-snug text-ivory"><Mic className="mr-1.5 inline h-3.5 w-3.5 text-mint" />&ldquo;{s.say}&rdquo;</p>
                <p className="mt-3 flex items-start gap-1.5 text-[14.5px] leading-snug text-ink/80"><CheckCheck className="mt-0.5 h-4 w-4 shrink-0 text-leaf" /> {s.out}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="py-16 md:py-24">
        <div className="mx-auto max-w-[1180px] px-5 md:px-8">
          <h2 className="max-w-3xl font-serif text-[40px] leading-[1.04] md:text-[56px]">Udhaar maangna ab <em className="text-leaf">sharmindagi nahi.</em></h2>
          <p className="mt-4 max-w-2xl text-[18px] leading-relaxed text-muted">Built for kirana owners in Indore, Patna, Coimbatore and Nashik — big type, big buttons, no forms, no jargon.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: Wallet, t: "Udhaar & jama by voice", d: "Natural Hinglish understood — dedh sau, dhai hazaar, saade teen sau, ₹2,400 or २४००. Say “15 tareekh tak” to set a due date." },
              { icon: QrCode, t: "UPI collect", d: "Save your UPI ID once. Every reminder carries a upi://pay link for the exact amount, and each customer gets a scannable QR." },
              { icon: Sun, t: "Aaj ka hisaab", d: "“Aaj ka hisaab batao” — credit given today, money collected, total outstanding and the top 3 dues, shown and spoken." },
              { icon: Undo2, t: "Galti? Undo by voice", d: "“Galti ho gayi” shows the last entry and reverses it after you confirm. Nothing is deleted — the reversal is on record." },
              { icon: CalendarClock, t: "Due dates & ageing", d: "Overdue badges, 0–7 / 8–30 / 30+ day ageing and an optional credit limit that warns before you confirm." },
              { icon: BellRing, t: "Pyaar bhare reminders", d: "Polite messages in each customer’s language. Tweak by voice, send one, or “sabko reminder bhejo” with progress." },
              { icon: MessagesSquare, t: "Customer voice replies", d: "“Maine aath sau de diye” becomes a pending claim — saved only after you verify the money arrived." },
              { icon: FileText, t: "Statements & CSV", d: "WhatsApp-ready statement per customer, a printable PDF view, and the whole ledger as CSV." },
              { icon: WifiOff, t: "Install it, use it offline", d: "Installable app. With no internet the khata still opens and typed entries work. Mic says “offline — type karein”." },
              { icon: ShieldCheck, t: "Never guesses money", d: "AI amounts are cross-checked by a deterministic number parser. Unsure? It asks: “Aapne ₹800 kaha ya ₹1,800?”" },
              { icon: Languages, t: "Do bhashayein, do log", d: "Your language and each customer’s — Hindi, Bhojpuri, Marathi, Tamil, English. Interface in Hindi, English or both." },
              { icon: AudioLines, t: "Free key, nothing to download", d: "One free Google AI Studio key powers voice. Keys stay on the server; the khata stays on your phone." },
            ].map((f, i) => (
              <div key={f.t} className="card group p-6 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-float)]">
                <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${i < 5 ? "bg-forest text-ivory" : "bg-mint text-forest"}`}><f.icon className="h-5 w-5" /></span>
                <h3 className="mt-5 font-serif text-[23px] leading-tight text-forest">{f.t}</h3>
                <p className="mt-2 text-[15.5px] leading-relaxed text-ink/75">{f.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LANGUAGES */}
      <section id="bhasha" className="border-y border-forest/8 bg-forest py-14 text-ivory md:py-16">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-8 px-5 md:flex-row md:items-center md:justify-between md:px-8">
          <h2 className="font-serif text-[38px] leading-tight md:text-[50px]">Aapki zubaan, <em className="text-mint">aapka khata.</em></h2>
          <ul className="flex flex-wrap gap-3">
            {["हिंदी", "भोजपुरी", "मराठी", "தமிழ்", "English", "Hinglish"].map((l) => (
              <li key={l} className="rounded-full border border-mint/30 bg-white/5 px-5 py-2.5 text-[19px] font-medium">{l}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* IMPACT */}
      <section id="impact" className="paper py-16 md:py-24">
        <div className="mx-auto max-w-[1180px] px-5 md:px-8">
          <p className="kicker text-leaf">Pilot plan</p>
          <h2 className="mt-2 font-serif text-[40px] leading-[1.04] md:text-[56px]">Pilot ka <em className="text-leaf">lakshya.</em></h2>
          <p className="mt-3 max-w-2xl text-[18px] text-muted">How we will know it works — targets for our first pilot in tier-2 and tier-3 cities.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="impact">
            {[
              ["20", "kirana shops", "in the first pilot"],
              ["200–500", "customers reached", "with polite, own-language reminders"],
              ["80%", "voice completion", "target: entries finished by voice alone"],
              ["30%", "less bookkeeping time", "vs. the paper khata"],
            ].map(([n, l, d]) => (
              <div key={l} className="card p-6">
                <div className="money text-[48px] leading-none text-forest">{n}</div>
                <div className="mt-3 text-[17px] font-bold text-ink">{l}</div>
                <div className="mt-1 text-[14.5px] text-muted">{d}</div>
              </div>
            ))}
          </div>
          <div className="card mt-10 flex flex-col items-start gap-5 p-7 md:flex-row md:items-center md:justify-between md:p-8">
            <div>
              <h3 className="font-serif text-[32px] leading-tight text-forest">Aaj ka pehla udhaar, <em className="text-leaf">bolkar likhiye.</em></h3>
              <p className="mt-1 text-[16px] text-muted">No sign-up. Works with no API key. Try the demo khata in one tap.</p>
            </div>
            <Link href="/app" className="flex min-h-14 shrink-0 items-center gap-3 rounded-2xl bg-forest px-7 text-[18px] font-bold text-ivory hover:bg-forest-2"><Mic className="h-5 w-5" /> Open Udhaar Vaani</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-forest/8 py-10">
        <div className="mx-auto grid max-w-[1180px] gap-8 px-5 md:grid-cols-[1.2fr_1fr_1fr] md:px-8">
          <div>
            <Logo />
            <p className="mt-3 max-w-sm text-[14.5px] text-muted">A voice-first udhaar khata for India&rsquo;s kirana shops. Built for the Scaler × Wispr Flow &ldquo;India Runs on Voice&rdquo; hackathon.</p>
          </div>
          <div className="text-[15px]">
            <div className="kicker text-muted">App</div>
            <ul className="mt-3 flex flex-col gap-2 font-medium">
              <li><Link href="/app" className="hover:text-forest">Bolo · Speak</Link></li>
              <li><Link href="/app/dashboard" className="hover:text-forest">Khata · Dashboard</Link></li>
              <li><Link href="/app/customers" className="hover:text-forest">Grahak · Customers</Link></li>
              <li><Link href="/app/settings" className="hover:text-forest">Settings &amp; UPI</Link></li>
            </ul>
          </div>
          <div className="text-[15px]">
            <div className="kicker text-muted">Project</div>
            <ul className="mt-3 flex flex-col gap-2 font-medium">
              <li><a href="https://github.com/Ak759-wq/udhaar-vaani" className="hover:text-forest">GitHub (open source)</a></li>
              <li className="text-muted">Speech: Google Gemini · Whisper optional</li>
              <li className="text-muted">Data stays on your device</li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
