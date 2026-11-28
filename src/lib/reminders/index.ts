/** Culturally appropriate, polite reminder templates per language (no keys needed). */
import { formatINR, type LangCode } from "../ledger";

export type Tone = "warm" | "short" | "extra_polite";

interface Vars { name: string; amountPaise: number; shop: string; dueDate?: string }

const T: Record<LangCode, Record<Tone, (v: Vars & { amt: string }) => string>> = {
  hi: {
    warm: (v) => `Namaste ${v.name}! Aasha hai aap acche honge. Aapke khate mein ${v.amt} baaki hain. Jab aapko suvidha ho, kripya payment kar dijiye.${v.dueDate ? ` Ho sake to ${v.dueDate} tak.` : ""} Dhanyavaad! — ${v.shop}`,
    short: (v) => `Namaste ${v.name}, aapke khate mein ${v.amt} baaki hain. Suvidha anusaar payment kar dijiye. Dhanyavaad — ${v.shop}`,
    extra_polite: (v) => `Aadarniya ${v.name}, saadar namaste! Aasha hai ghar mein sab kushal-mangal hai. Ek chhota sa nivedan tha — aapke khate mein ${v.amt} baaki hain. Koi jaldi nahi hai, jab bhi aapko suvidha ho tab de dijiyega.${v.dueDate ? ` ${v.dueDate} tak ho sake to badi meharbani.` : ""} Aapke saath ke liye hamesha aabhaari hain. — ${v.shop}`,
  },
  bho: {
    warm: (v) => `Pranam ${v.name}! Aasha ba rauaa sab thik hoib. Rauaa khata mein ${v.amt} baaki ba. Jab suvidha hoe, kripa karke chuka dihin.${v.dueDate ? ` ${v.dueDate} le ho sake t badhiya.` : ""} Dhanyabad! — ${v.shop}`,
    short: (v) => `Pranam ${v.name}, rauaa khata mein ${v.amt} baaki ba. Suvidha se de dihin. Dhanyabad — ${v.shop}`,
    extra_polite: (v) => `Aadarniya ${v.name}, pranam! Ghar-parivaar mein sab kushal hoi. Ek chhot nivedan ba — rauaa khata mein ${v.amt} baaki ba. Koi jaldi naikhe, jab mann kare tab de dihin. Rauaa saath khatir aabhaar ba. — ${v.shop}`,
  },
  mr: {
    warm: (v) => `नमस्कार ${v.name}! आपण बरे असाल अशी आशा आहे. आपल्या खात्यावर ${v.amt} बाकी आहेत. आपल्या सोयीनुसार कृपया पैसे भरावेत.${v.dueDate ? ` शक्य असल्यास ${v.dueDate} पर्यंत.` : ""} धन्यवाद! — ${v.shop}`,
    short: (v) => `नमस्कार ${v.name}, आपल्या खात्यावर ${v.amt} बाकी आहेत. सोयीनुसार भरावेत. धन्यवाद — ${v.shop}`,
    extra_polite: (v) => `आदरणीय ${v.name}, सप्रेम नमस्कार! घरी सर्व कुशल असेल अशी आशा आहे. एक छोटीशी विनंती — आपल्या खात्यावर ${v.amt} बाकी आहेत. कोणतीही घाई नाही, आपल्या सोयीनुसार द्यावेत. आपल्या साथीबद्दल मनःपूर्वक आभार. — ${v.shop}`,
  },
  ta: {
    warm: (v) => `வணக்கம் ${v.name}! நீங்கள் நலமாக இருப்பீர்கள் என நம்புகிறோம். உங்கள் கணக்கில் ${v.amt} நிலுவையில் உள்ளது. உங்களுக்கு வசதியான நேரத்தில் தயவுசெய்து செலுத்துங்கள்.${v.dueDate ? ` முடிந்தால் ${v.dueDate}க்குள்.` : ""} நன்றி! — ${v.shop}`,
    short: (v) => `வணக்கம் ${v.name}, உங்கள் கணக்கில் ${v.amt} நிலுவை. வசதிப்படி செலுத்துங்கள். நன்றி — ${v.shop}`,
    extra_polite: (v) => `மதிப்பிற்குரிய ${v.name}, அன்பான வணக்கம்! வீட்டில் அனைவரும் நலமா? ஒரு சிறிய வேண்டுகோள் — உங்கள் கணக்கில் ${v.amt} நிலுவையில் உள்ளது. அவசரம் இல்லை, உங்கள் வசதிப்படி செலுத்துங்கள். உங்கள் ஆதரவுக்கு நன்றி. — ${v.shop}`,
  },
  en: {
    warm: (v) => `Namaste ${v.name}! Hope you are doing well. A balance of ${v.amt} is pending on your account with ${v.shop}. Please pay whenever convenient.${v.dueDate ? ` If possible, by ${v.dueDate}.` : ""} Thank you!`,
    short: (v) => `Namaste ${v.name}, ${v.amt} is pending on your account with ${v.shop}. Please pay when convenient. Thanks!`,
    extra_polite: (v) => `Dear ${v.name}, warm greetings! Hope all is well at home. Just a gentle note — ${v.amt} is pending on your account with ${v.shop}. There's no hurry at all; please settle whenever it suits you. Thank you for always being with us.`,
  },
};

export function buildReminder(lang: LangCode, vars: Vars, tone: Tone = "warm"): string {
  const amt = formatINR(vars.amountPaise);
  return (T[lang] ?? T.hi)[tone]({ ...vars, amt });
}

export interface EditResult { lang: LangCode; tone: Tone; dueDate?: string; understood: boolean }

/** Rule-based voice edit instructions for a reminder draft ("thoda chhota karo", "Marathi mein", "aur politely"). */
export function interpretEdit(instruction: string, current: { lang: LangCode; tone: Tone; dueDate?: string }): EditResult {
  const t = instruction.toLowerCase();
  let { lang, tone, dueDate } = current;
  let understood = false;
  const langs: [RegExp, LangCode][] = [
    [/marathi|मराठी/, "mr"], [/tamil|தமிழ்|तमिल/, "ta"], [/bhojpuri|भोजपुरी/, "bho"], [/english|angrezi|अंग्रेज़ी|अंग्रेजी/, "en"], [/hindi|हिंदी|हिन्दी/, "hi"],
  ];
  for (const [re, l] of langs) if (re.test(t)) { lang = l; understood = true; }
  if (/chhot|chot|short|kam shabd|छोटा/.test(t)) { tone = "short"; understood = true; }
  if (/polite|pyaar|pyar|izzat|aadar|vinamra|narm|naram|respect|विनम्र|आदर/.test(t)) { tone = "extra_polite"; understood = true; }
  if (/normal|pehle jaisa|warm/.test(t)) { tone = "warm"; understood = true; }
  const d = t.match(/(\d{1,2})\s*(tarikh|tareekh|date|तारीख)/);
  if (d) { dueDate = `${d[1]} tarikh`; understood = true; }
  if (/(sunday|ravivar|itvaar|रविवार)/.test(t)) { dueDate = "Ravivaar"; understood = true; }
  if (/(month end|mahine ke ant|mahine ke aakhir)/.test(t)) { dueDate = "mahine ke ant"; understood = true; }
  return { lang, tone, dueDate, understood };
}
