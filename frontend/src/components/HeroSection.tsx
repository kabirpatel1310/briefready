import { motion } from 'framer-motion';
import { ArrowRight, Sparkles } from 'lucide-react';
import { PrismVisualization } from './PrismVisualization';

interface HeroSectionProps {
  onFocusComposer: () => void;
  onOpenSample: () => void;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function HeroSection({ onFocusComposer, onOpenSample }: HeroSectionProps) {
  return (
    <section className="relative border-b border-outline-variant/80 overflow-hidden">
      {/* Subtle blueprint grid behind hero */}
      <div
        className="pointer-events-none absolute inset-0 blueprint-grid opacity-55 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_40%,black,transparent)]"
        aria-hidden="true"
      />
      {/* Ambient floating gradient orbs */}
      <div
        className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-primary/8 blur-3xl orb-drift"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-10 right-0 w-[28rem] h-[28rem] rounded-full bg-secondary/12 blur-3xl orb-drift-reverse"
        aria-hidden="true"
      />

      <div className="relative max-w-[1360px] mx-auto px-gutter-md md:px-page-margin py-10 md:py-16 grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
        {/* Left: Oversized Editorial Typography */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
          className="lg:col-span-6 flex flex-col gap-gutter-lg"
        >
          <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-surface-container/90 border border-outline/90">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" aria-hidden="true" />
            <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-[0.06em]">
              Freelancer Clarification Engine
            </span>
          </div>

          <h1 className="font-headline text-display-xl-mobile md:text-display-xl font-bold text-on-surface text-balance">
            Turn vague requests into{' '}
            <span className="bg-gradient-to-r from-primary via-tertiary to-secondary bg-clip-text text-transparent">
              build-ready briefs.
            </span>
          </h1>

          <p className="font-body text-body-lg text-on-surface-variant max-w-prose text-pretty">
            Stop guessing what your client means. Extract what is clear, expose what is
            missing, and build with confidence.
          </p>

          <div className="flex flex-wrap items-center gap-gutter-lg pt-1">
            <button
              type="button"
              onClick={onFocusComposer}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[8px] bg-primary text-on-primary font-label text-label-lg font-semibold transition-[opacity,transform,box-shadow] duration-150 hover:opacity-92 hover:shadow-[0_0_26px_-6px_rgba(34,230,193,0.55)] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              <Sparkles className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>Paste Client Request</span>
            </button>

            <button
              type="button"
              onClick={onOpenSample}
              className="inline-flex items-center gap-1.5 font-label text-label-lg font-semibold text-on-surface-variant hover:text-primary transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm py-1"
            >
              <span>View Sample Analysis</span>
              <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
          </div>
        </motion.div>

        {/* Right: Pointer-responsive Luminous Prism Stage */}
        <motion.div
          initial={{ opacity: 0, y: 22, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.48, delay: 0.08, ease: EASE_OUT_EXPO }}
          className="lg:col-span-6"
        >
          <PrismVisualization mode="hero" />
        </motion.div>
      </div>
    </section>
  );
}
