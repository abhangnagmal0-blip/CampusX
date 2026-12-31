import { useState } from 'react';
import { ArrowRight, Calendar, ChevronLeft, ChevronRight, ShieldCheck, Star } from 'lucide-react';
import type { HeroSlide } from '../data/stage3MockData';

interface HeroBannerCarouselProps {
  slides: HeroSlide[];
  onNavigate: (viewId: string) => void;
}

export function HeroBannerCarousel({ slides, onNavigate }: HeroBannerCarouselProps) {
  const [index, setIndex] = useState(0);
  const safeIndex = index % slides.length;
  const slide = slides[safeIndex];

  const prev = () => setIndex((i) => (i - 1 + slides.length) % slides.length);
  const next = () => setIndex((i) => (i + 1) % slides.length);

  return (
    <div className="space-y-3">
      <div className="relative flex items-center gap-2">
        {slides.length > 1 && (
          <button
            type="button"
            onClick={prev}
            aria-label="Previous banner"
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#57534E] transition-colors hover:bg-[#EAE5DC] sm:flex"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        <div className="hero-emerald-banner relative flex-1 overflow-hidden rounded-xl px-6 py-5 text-[#FAF8F5] shadow-card">
          <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#C85A32]/20 blur-2xl" />

          <div className="relative flex flex-col items-start justify-between gap-5 md:flex-row md:items-center">
            <div className="flex items-center gap-5">
              <div className="relative hidden h-24 w-24 shrink-0 flex-col items-center justify-center rounded-xl border border-white/20 bg-[#1C1917]/40 p-2 text-center shadow-card sm:flex">
                <span className="absolute -left-2 -top-2 rotate-[-14deg] rounded-full bg-[#D97706] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-[#1C1917] shadow">
                  {slide.badgeTop}
                </span>
                <ShieldCheck className="mb-1 h-5 w-5 text-[#E6F2EE]" />
                <div className="text-[13px] font-extrabold leading-tight text-white">
                  {slide.badgeTitle}
                </div>
                <div className="mt-1 flex items-center gap-0.5 text-[#FEF3C7]">
                  <Star className="h-2.5 w-2.5 fill-current" />
                  <Star className="h-2.5 w-2.5 fill-current" />
                  <Star className="h-2.5 w-2.5 fill-current" />
                  <Star className="h-2.5 w-2.5 fill-current" />
                  <Star className="h-2.5 w-2.5 fill-current" />
                </div>
                <div className="mt-1 text-[9px] font-medium text-[#E6F2EE]/80">
                  {slide.badgeSub}
                </div>
              </div>

              <div className="max-w-xl">
                <h2 className="font-display text-[16px] font-extrabold uppercase leading-snug tracking-tight text-white sm:text-[18px]">
                  {slide.headline}
                </h2>
                <p className="mt-1.5 text-[13px] font-medium text-[#E6F2EE]/90">
                  {slide.subline}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-start md:items-center">
              <button
                type="button"
                onClick={() => onNavigate(slide.targetView)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#C85A32] px-4 py-2 text-[13px] font-semibold text-white shadow-card transition-colors hover:bg-[#A84824]"
              >
                <span>{slide.ctaLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#E6F2EE]/80">
                <Calendar className="h-3 w-3" />
                <span>{slide.ctaMeta}</span>
              </div>
            </div>
          </div>
        </div>

        {slides.length > 1 && (
          <button
            type="button"
            onClick={next}
            aria-label="Next banner"
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#57534E] transition-colors hover:bg-[#EAE5DC] sm:flex"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Pagination dots */}
      {slides.length > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setIndex(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === safeIndex ? 'w-3.5 bg-[#1B5E4A]' : 'w-1.5 bg-[#D6D0C4] hover:bg-[#78716C]'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
