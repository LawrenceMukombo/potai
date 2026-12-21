'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, Sparkles } from 'lucide-react';
import { useLowDataMode } from '@/components/AppShell';

interface CarouselSlide {
  id: string;
  badge: string;
  headline: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  gradientClass: string;
  images: Array<{ src: string; alt: string; href: string }>;
}

const SLIDES: CarouselSlide[] = [
  {
    id: 'local-deals',
    badge: 'North-Western Province · Verified Zambian Marketplace',
    headline: 'Great deals, verified sellers, right in your district.',
    description:
      'Shop electronics, solar power, furniture, tools, and farm produce across Solwezi, Manyama, and Kalumbila with SecureTrade verification.',
    ctaLabel: 'Shop now',
    ctaHref: '/browse',
    secondaryLabel: 'Start selling',
    secondaryHref: '/seller/listings',
    gradientClass: 'from-[#0E6400] via-[#198A00] to-[#111111]',
    images: [
      { src: '/images/listings/business-laptop-i5.jpg', alt: 'Business Laptop', href: '/browse?category=electronics' },
      { src: '/images/listings/solar-inverter-5kva.jpg', alt: '5kVA Solar Inverter', href: '/browse?category=solar-energy' },
    ],
  },
  {
    id: 'solar-power',
    badge: 'Solar & Hardware · Supervised Inspection Eligible',
    headline: 'Power your home & site with reliable solar and pro tools.',
    description:
      'Compare hybrid MPPT inverters and brushless 18V cordless toolkits from verified Solwezi and Kalumbila merchants.',
    ctaLabel: 'Explore Solar & Tools',
    ctaHref: '/browse?category=solar-energy',
    secondaryLabel: 'Inspectable items',
    secondaryHref: '/browse?inspectionEligible=true',
    gradientClass: 'from-[#111111] via-[#1B3A18] to-[#0D5E00]',
    images: [
      { src: '/images/listings/solar-inverter-5kva.jpg', alt: '5kVA Hybrid Solar Inverter', href: '/browse?category=solar-energy' },
      { src: '/images/listings/cordless-drill-kit.jpg', alt: '18V Brushless Cordless Drill Kit', href: '/browse?category=hardware-tools' },
    ],
  },
  {
    id: 'home-craft',
    badge: 'Home & Office · Solwezi, Manyama & Kalumbila',
    headline: 'Modern comfort & Zambian hardwood craftsmanship.',
    description:
      'Upgrade your living room or study with quality local sofas and handcrafted solid timber desks at transparent Kwacha prices.',
    ctaLabel: 'Shop Home & Living',
    ctaHref: '/browse?category=home-living',
    secondaryLabel: 'Browse Education',
    secondaryHref: '/browse?category=education',
    gradientClass: 'from-[#8F1D14] via-[#B83B0A] to-[#191919]',
    images: [
      { src: '/images/listings/three-seater-sofa.jpg', alt: 'Three-Seater Fabric Sofa', href: '/browse?category=home-living' },
      { src: '/images/listings/timber-study-desk.jpg', alt: 'Solid Timber Study Desk', href: '/browse?category=education' },
    ],
  },
  {
    id: 'farm-fresh',
    badge: 'Agriculture · Same-Day Local Corridor Collection',
    headline: 'Fresh from North-Western farms directly to your table.',
    description:
      'Support verified local producers in Manyama and Solwezi with daily farm-fresh trays and transparent handover inspection.',
    ctaLabel: 'Shop Agriculture',
    ctaHref: '/browse?category=agriculture',
    secondaryLabel: 'How SecureTrade Works',
    secondaryHref: '/trust',
    gradientClass: 'from-[#146B00] via-[#EF7D00] to-[#111111]',
    images: [
      { src: '/images/listings/farm-eggs-tray.jpg', alt: 'Fresh Farm Eggs Tray of 30', href: '/browse?category=agriculture' },
      { src: '/images/listings/timber-study-desk.jpg', alt: 'Local Timber Craft', href: '/browse?category=education' },
    ],
  },
];

export function HeroCarousel() {
  const { lowDataMode } = useLowDataMode();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (!isPlaying || isHovered) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isPlaying, isHovered]);

  const slide = SLIDES[activeIndex]!;

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % SLIDES.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured marketplace promotions"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative rounded-3xl bg-gradient-to-br ${slide.gradientClass} text-white overflow-hidden shadow-md transition-colors duration-700`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gradient-to-br from-[#EF7D00]/40 via-[#DE2010]/25 to-transparent blur-3xl"
      />

      <div className="relative grid grid-cols-1 lg:grid-cols-12 items-center min-h-[300px] sm:min-h-[340px]">
        <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12 pb-16 sm:pb-14 space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#DE2010]/90 to-[#EF7D00]/90 px-3.5 py-1 text-xs font-bold text-white shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-white" />
            <span>{slide.badge}</span>
          </span>
          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-tight">
            {slide.headline}
          </h1>
          <p className="text-white/90 text-sm sm:text-base max-w-xl leading-relaxed">{slide.description}</p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href={slide.ctaHref}
              className="inline-flex items-center gap-2 rounded-full bg-white text-[#191919] hover:bg-amber-50 font-bold text-sm px-6 py-2.5 shadow-md transition"
            >
              <span>{slide.ctaLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={slide.secondaryHref}
              className="inline-flex items-center gap-2 rounded-full border-2 border-white/80 text-white hover:bg-white/15 font-bold text-sm px-5 py-2.5 transition"
            >
              <span>{slide.secondaryLabel}</span>
            </Link>
          </div>
        </div>

        {!lowDataMode && (
          <div className="hidden lg:grid lg:col-span-5 grid-cols-2 gap-3.5 p-6 pr-8 pb-14">
            {slide.images.map((img) => (
              <Link
                key={`${slide.id}-${img.src}`}
                href={img.href}
                className="group rounded-2xl overflow-hidden bg-white/10 aspect-square shadow-lg ring-1 ring-white/20"
              >
                <img
                  src={img.src}
                  alt={img.alt}
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Dots (Center) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2">
        {SLIDES.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            aria-label={`Go to slide ${idx + 1}: ${s.headline}`}
            aria-current={idx === activeIndex ? 'true' : undefined}
            onClick={() => setActiveIndex(idx)}
            className={`h-2 rounded-full transition-all ${
              idx === activeIndex ? 'w-6 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'
            }`}
          />
        ))}
      </div>

      {/* Bottom-Right eBay-Style Prev / Next / Pause Controls */}
      <div className="absolute bottom-3.5 right-4 flex items-center gap-1.5">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous slide"
          className="h-8 w-8 rounded-full bg-white/90 hover:bg-white text-[#191919] flex items-center justify-center shadow transition"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={goNext}
          aria-label="Next slide"
          className="h-8 w-8 rounded-full bg-white/90 hover:bg-white text-[#191919] flex items-center justify-center shadow transition"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          aria-label={isPlaying ? 'Pause carousel' : 'Play carousel'}
          className="h-8 w-8 rounded-full bg-white/90 hover:bg-white text-[#191919] flex items-center justify-center shadow transition"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
      </div>
    </section>
  );
}
