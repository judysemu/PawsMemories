import type { ReactNode } from "react";
import { ArrowRight, Box, Camera, Check, ChevronDown, Film, Heart, PackageCheck, Sparkles, Truck } from "lucide-react";

const PRODUCT_URL = import.meta.env.VITE_SHOPIFY_PET_MEMORIAL_PRODUCT_URL
  || "https://pawprints-by-pawsome3d.myshopify.com/products/pet-memorial-keepsakes-digital-heirloom";
const DIGITAL_VARIANT = import.meta.env.VITE_SHOPIFY_PET_MEMORIAL_DIGITAL_VARIANT_ID || "53496051237045";
const HEIRLOOM_VARIANT = import.meta.env.VITE_SHOPIFY_PET_MEMORIAL_HEIRLOOM_VARIANT_ID || "53496051269813";

function packageLink(variantId: string) {
  const url = new URL(PRODUCT_URL);
  url.searchParams.set("variant", variantId);
  return url.toString();
}

const questions = [
  {
    question: "What photos should I prepare?",
    answer: "A few clear photos from different angles are helpful, especially a well-lit face and full-body view. Distinctive markings and favorite details help shape the likeness.",
  },
  {
    question: "How do I send the photos?",
    answer: "After checkout, we’ll send the next steps for sharing your photos and the details you’d like included in the memorial.",
  },
  {
    question: "Does the Digital Memorial include a figurine?",
    answer: "The $49 Digital Memorial is digital-only. The $129 Heirloom Memorial includes the digital experience and one custom 3D printed figurine. Shipping is shown at checkout.",
  },
  {
    question: "Will the 3D likeness be an exact copy?",
    answer: "Every companion is different. The result depends on the clarity and angles of the photos, coat detail, and pose. We’ll review the photos as part of the process.",
  },
];

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-[11px] font-bold uppercase tracking-[.22em] text-[#77644f]">{children}</p>;
}

export default function PetMemorialPage() {
  return (
    <div className="w-full overflow-hidden bg-[#f8f6f1] text-[#29251f]">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
        <a href="/pet-memorial-models" className="flex items-center gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#876c4f]" aria-label="Pawsome3D Pet Memorials home">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-[#e9e3d9] text-[#5d4937]"><Heart size={18} strokeWidth={1.8} aria-hidden="true" /></span>
          <span className="leading-tight"><span className="block text-sm font-bold tracking-[.08em]">PAWSOME3D</span><span className="block text-[10px] tracking-[.16em] text-[#776f64]">PET MEMORIALS</span></span>
        </a>
        <nav aria-label="Memorial page" className="hidden items-center gap-8 text-sm text-[#5e574d] md:flex">
          <a className="transition-colors hover:text-[#29251f] focus-visible:underline motion-reduce:transition-none" href="#packages">Packages</a>
          <a className="transition-colors hover:text-[#29251f] focus-visible:underline motion-reduce:transition-none" href="#process">How it works</a>
          <a className="transition-colors hover:text-[#29251f] focus-visible:underline motion-reduce:transition-none" href="#questions">Questions</a>
        </nav>
        <a href="#packages" className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#29251f] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#4c3e32] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#876c4f] motion-reduce:transition-none">Explore packages</a>
      </header>

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-16 pt-10 sm:px-8 sm:pb-24 sm:pt-16 lg:grid-cols-[1.02fr_.98fr] lg:gap-16 lg:px-12 lg:pb-28">
          <div className="max-w-2xl">
            <Eyebrow>A personal way to remember</Eyebrow>
            <h1 className="mt-5 font-serif text-5xl leading-[1.05] tracking-[-.04em] sm:text-6xl lg:text-[4.5rem]">A little more of them, <span className="italic text-[#80684f]">to keep.</span></h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-[#625b52] sm:text-lg">Turn the photos you love into a custom 3D memorial: a gentle, interactive tribute on screen, with an heirloom figurine option to hold close.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#packages" className="inline-flex min-h-14 items-center justify-center gap-3 rounded-full bg-[#29251f] px-7 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(41,37,31,.14)] transition-all hover:-translate-y-0.5 hover:bg-[#4c3e32] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#876c4f] motion-reduce:transform-none motion-reduce:transition-none">Find your keepsake <ArrowRight size={16} aria-hidden="true" /></a>
              <a href="#process" className="inline-flex min-h-14 items-center justify-center rounded-full border border-[#d8d0c5] px-7 text-sm font-semibold text-[#4c453c] transition-colors hover:bg-white/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#876c4f] motion-reduce:transition-none">See how it works</a>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-[#e4ddd2] pt-6 text-xs font-medium text-[#655d52]">
              <span className="inline-flex items-center gap-2"><Box size={15} className="text-[#80684f]" aria-hidden="true" /> Interactive 3D tribute</span>
              <span className="inline-flex items-center gap-2"><Film size={15} className="text-[#80684f]" aria-hidden="true" /> Remembrance reel</span>
              <span className="inline-flex items-center gap-2"><PackageCheck size={15} className="text-[#80684f]" aria-hidden="true" /> Optional printed heirloom</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[34rem]">
            <div className="absolute -left-8 top-12 h-40 w-40 rounded-full bg-[#e3e5d9] blur-2xl sm:-left-12 sm:h-56 sm:w-56" aria-hidden="true" />
            <div className="absolute -right-5 bottom-8 h-44 w-44 rounded-full bg-[#eadfcf] blur-2xl sm:-right-10 sm:h-60 sm:w-60" aria-hidden="true" />
            <div className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-[#e8e6de] p-5 shadow-[0_30px_80px_rgba(61,51,38,.14)] sm:rounded-[2.5rem] sm:p-8">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(255,255,255,.85),rgba(255,255,255,0)_68%)]" aria-hidden="true" />
              <div className="relative flex items-center justify-between gap-4">
                <span className="rounded-full border border-[#d7d2c8] bg-white/70 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[.15em] text-[#6d6255]">A 3D portrait example</span>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white/70 text-[#80684f]"><Sparkles size={16} aria-hidden="true" /></span>
              </div>
              <div className="relative mx-auto mt-4 aspect-[.94] max-h-[31rem] overflow-hidden rounded-[1.6rem] bg-[#d9d9d2] sm:rounded-[2rem]">
                <img src="/featured-models/boston-terrier.webp" alt="Illustrative 3D portrait of a Boston terrier; each memorial is made from the customer’s own photos" className="h-full w-full object-cover object-center" fetchPriority="high" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#28241f]/70 via-[#28241f]/20 to-transparent px-5 pb-5 pt-20 sm:px-7 sm:pb-7">
                  <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-white/75">Made from your photos</p>
                  <p className="mt-1 font-serif text-2xl italic text-white sm:text-3xl">A likeness that feels like them.</p>
                </div>
              </div>
              <p className="relative mt-3 text-center text-[10px] leading-5 text-[#6f675d]">Illustrative sample. Your memorial is created from the photos you provide.</p>
            </div>
          </div>
        </section>

        <section className="border-y border-[#e6dfd4] bg-[#f1eee7] px-5 py-7 sm:px-8 lg:px-12">
          <div className="mx-auto grid max-w-6xl gap-5 text-center sm:grid-cols-3 sm:gap-8">
            <div><p className="font-serif text-xl text-[#3c352c]">Your photos</p><p className="mt-1 text-xs leading-5 text-[#6c645a]">The beginning of a custom 3D likeness</p></div>
            <div><p className="font-serif text-xl text-[#3c352c]">A digital memorial</p><p className="mt-1 text-xs leading-5 text-[#6c645a]">A shareable page with interactive 3D and motion</p></div>
            <div><p className="font-serif text-xl text-[#3c352c]">An heirloom option</p><p className="mt-1 text-xs leading-5 text-[#6c645a]">Add a 3D printed figurine to keep close</p></div>
          </div>
        </section>

        <section id="packages" className="scroll-mt-8 px-5 py-20 sm:px-8 sm:py-28 lg:px-12">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <Eyebrow>Two ways to remember</Eyebrow>
              <h2 className="mt-4 font-serif text-4xl tracking-[-.03em] sm:text-5xl">Choose the keepsake that feels right.</h2>
              <p className="mt-4 text-sm leading-7 text-[#625b52] sm:text-base">Both begin with a custom digital twin made from your pet’s photos. Add a printed figurine when you want a memory you can hold.</p>
            </div>

            <div className="mt-12 grid gap-5 lg:grid-cols-2 lg:gap-7">
              <article className="flex flex-col rounded-[1.75rem] border border-[#ded7cc] bg-white/75 p-6 shadow-[0_12px_40px_rgba(61,51,38,.05)] sm:p-9">
                <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#796850]">Digital keepsake</p><h3 className="mt-2 font-serif text-3xl">Digital Memorial</h3></div><span className="rounded-full bg-[#f0ece4] p-3 text-[#796850]"><Heart size={20} aria-hidden="true" /></span></div>
                <div className="mt-6 flex items-baseline gap-2"><span className="font-serif text-5xl tracking-tight">$49</span><span className="text-sm text-[#746d63]">one time</span></div>
                <p className="mt-3 min-h-12 text-sm leading-6 text-[#625b52]">A personal, interactive tribute you can revisit and share with the people who loved them.</p>
                <ul className="mt-6 space-y-3 border-t border-[#e8e2d8] pt-6 text-sm text-[#4f4941]">
                  <li className="flex gap-3"><Check size={17} className="mt-0.5 shrink-0 text-[#7a896d]" aria-hidden="true" /> Custom 3D digital twin from your photos</li>
                  <li className="flex gap-3"><Check size={17} className="mt-0.5 shrink-0 text-[#7a896d]" aria-hidden="true" /> Interactive WebGL memorial page</li>
                  <li className="flex gap-3"><Check size={17} className="mt-0.5 shrink-0 text-[#7a896d]" aria-hidden="true" /> Animated turntable and remembrance video reel</li>
                  <li className="flex gap-3"><Check size={17} className="mt-0.5 shrink-0 text-[#7a896d]" aria-hidden="true" /> Digital delivery; no shipping</li>
                </ul>
                <a href={packageLink(DIGITAL_VARIANT)} target="_blank" rel="noopener noreferrer" className="mt-8 inline-flex min-h-14 items-center justify-center gap-2 rounded-full border border-[#b7a68f] px-6 text-sm font-semibold text-[#3e3529] transition-colors hover:bg-[#f4f0e9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#876c4f] motion-reduce:transition-none">Choose Digital Memorial <ArrowRight size={16} aria-hidden="true" /></a>
                <p className="mt-3 text-center text-[11px] text-[#766e64]">Secure checkout on Shopify</p>
              </article>

              <article className="relative flex flex-col overflow-hidden rounded-[1.75rem] border border-[#514538] bg-[#302b24] p-6 text-[#f8f5ee] shadow-[0_18px_50px_rgba(41,37,31,.17)] sm:p-9">
                <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full border border-white/10" aria-hidden="true" /><div className="absolute -right-8 -top-12 h-40 w-40 rounded-full border border-white/10" aria-hidden="true" />
                <div className="relative flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#d7c4a6]">Digital + physical</p><h3 className="mt-2 font-serif text-3xl">Heirloom Memorial</h3></div><span className="rounded-full bg-white/10 p-3 text-[#dfcbaa]"><PackageCheck size={20} aria-hidden="true" /></span></div>
                <div className="relative mt-6 flex items-baseline gap-2"><span className="font-serif text-5xl tracking-tight">$129</span><span className="text-sm text-[#c9c0b2]">one time</span></div>
                <p className="relative mt-3 min-h-12 text-sm leading-6 text-[#d8d0c4]">The complete digital memorial, paired with a custom 3D printed figurine of your companion.</p>
                <ul className="relative mt-6 space-y-3 border-t border-white/15 pt-6 text-sm text-[#eee8dd]">
                  <li className="flex gap-3"><Check size={17} className="mt-0.5 shrink-0 text-[#c9d1b8]" aria-hidden="true" /> Everything in the Digital Memorial</li>
                  <li className="flex gap-3"><Check size={17} className="mt-0.5 shrink-0 text-[#c9d1b8]" aria-hidden="true" /> Custom 3D printed figurine</li>
                  <li className="flex gap-3"><Check size={17} className="mt-0.5 shrink-0 text-[#c9d1b8]" aria-hidden="true" /> Made to order from your pet’s 3D likeness</li>
                  <li className="flex gap-3"><Truck size={17} className="mt-0.5 shrink-0 text-[#c9d1b8]" aria-hidden="true" /> Shipping shown during checkout</li>
                </ul>
                <a href={packageLink(HEIRLOOM_VARIANT)} target="_blank" rel="noopener noreferrer" className="relative mt-8 inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#e6d4b7] px-6 text-sm font-semibold text-[#302b24] transition-colors hover:bg-[#f1e5d2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white motion-reduce:transition-none">Choose Heirloom Memorial <ArrowRight size={16} aria-hidden="true" /></a>
                <p className="relative mt-3 text-center text-[11px] text-[#c9c0b2]">Secure checkout on Shopify</p>
              </article>
            </div>
            <p className="mx-auto mt-5 max-w-3xl text-center text-xs leading-6 text-[#746d63]">Your $129 Heirloom package includes one figurine. Shipping, if applicable, is calculated by Shopify at checkout. The $49 Digital Memorial does not include a physical item.</p>
          </div>
        </section>

        <section id="process" className="border-y border-[#e6dfd4] bg-[#f1eee7] px-5 py-20 sm:px-8 sm:py-24 lg:px-12">
          <div className="mx-auto max-w-6xl">
            <div className="max-w-2xl"><Eyebrow>Gentle, simple steps</Eyebrow><h2 className="mt-4 font-serif text-4xl tracking-[-.03em] sm:text-5xl">From a favorite photo to a lasting tribute.</h2></div>
            <div className="mt-10 grid gap-4 md:grid-cols-3 md:gap-6">
              {[
                { number: "01", icon: Camera, title: "Choose your package", body: "Select Digital or Heirloom and complete your order through Shopify." },
                { number: "02", icon: Heart, title: "Share their story", body: "We’ll send next steps for sharing photos and the little details you’d like us to remember." },
                { number: "03", icon: Box, title: "Keep them close", body: "Your custom 3D memorial is prepared. The Heirloom package also includes a printed figurine." },
              ].map(({ number, icon: Icon, title, body }) => <article key={number} className="rounded-2xl border border-[#e0d9ce] bg-[#faf8f3] p-6 sm:p-7"><div className="flex items-center justify-between"><span className="font-serif text-sm text-[#88765e]">{number}</span><Icon size={19} className="text-[#80684f]" aria-hidden="true" /></div><h3 className="mt-8 font-serif text-2xl">{title}</h3><p className="mt-3 text-sm leading-7 text-[#625b52]">{body}</p></article>)}
            </div>
            <div className="mt-7 flex items-start gap-3 rounded-2xl border border-[#dfd7ca] bg-white/60 p-5 text-sm leading-6 text-[#625b52]"><Sparkles size={17} className="mt-0.5 shrink-0 text-[#80684f]" aria-hidden="true" /><p>Clear photos from a few angles help us capture the details that make your companion unmistakably yours. The final likeness and animation depend on the images provided.</p></div>
          </div>
        </section>

        <section id="questions" className="scroll-mt-8 px-5 py-20 sm:px-8 sm:py-24 lg:px-12">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[.75fr_1.25fr] lg:gap-20">
            <div><Eyebrow>A few helpful details</Eyebrow><h2 className="mt-4 font-serif text-4xl tracking-[-.03em]">Questions, answered with care.</h2><p className="mt-4 text-sm leading-7 text-[#625b52]">Want to ask something before choosing? <a className="font-semibold text-[#5d4937] underline decoration-[#b8a68f] underline-offset-4" href="mailto:gibi@furryfriend.cc?subject=Pet%20Memorial%20Keepsake">Contact Pawsome3D</a>.</p></div>
            <div className="divide-y divide-[#e4ddd2] border-y border-[#e4ddd2]">
              {questions.map(({ question, answer }) => <details key={question} className="group py-5"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left font-semibold text-[#39342d] marker:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#876c4f]"><span>{question}</span><ChevronDown size={18} className="shrink-0 text-[#80684f] transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" /></summary><p className="max-w-2xl pr-8 pt-3 text-sm leading-7 text-[#625b52]">{answer}</p></details>)}
            </div>
          </div>
        </section>

        <section className="px-5 pb-16 sm:px-8 sm:pb-20 lg:px-12">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 rounded-[1.75rem] bg-[#e8e3d8] p-7 sm:p-10 md:flex-row md:items-center">
            <div><Eyebrow>For the memories that stay</Eyebrow><h2 className="mt-3 max-w-2xl font-serif text-3xl leading-tight tracking-[-.03em] sm:text-4xl">Make space for one more way to remember.</h2></div>
            <a href="#packages" className="inline-flex min-h-14 shrink-0 items-center justify-center gap-2 rounded-full bg-[#29251f] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#4c3e32] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#876c4f] motion-reduce:transition-none">View the packages <ArrowRight size={16} aria-hidden="true" /></a>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e6dfd4] px-5 py-7 text-xs text-[#746d63] sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p>© {new Date().getFullYear()} Pawsome3D · Made with care for the companions we carry with us.</p><a href="/" className="font-medium underline decoration-[#c4b8a8] underline-offset-4 hover:text-[#29251f]">Pawsome3D home</a></div>
      </footer>
    </div>
  );
}
