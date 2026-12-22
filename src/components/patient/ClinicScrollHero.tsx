import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Building2,
  FlaskConical,
  HeartPulse,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';

interface ClinicZone {
  id: string;
  step: string;
  title: string;
  subtitle: string;
  description: string;
  image: string;
  alt: string;
  icon: typeof Building2;
}

const CLINIC_ZONES: ClinicZone[] = [
  {
    id: 'lobby',
    step: '01',
    title: 'Your Health, Our Priority.',
    subtitle: 'Reception Lobby & Digital Check-In',
    description:
      'Step into a calm, sunlit outpatient clinic designed around clear digital tokens, transparent wait estimates, and warm front-desk guidance.',
    image: '/src/assets/images/clinic_lobby_hero_1797665410774.jpg',
    alt: 'Bright modern Smart Clinic reception lobby with oak paneling and calm seating',
    icon: Building2,
  },
  {
    id: 'corridor',
    step: '02',
    title: 'Guided, Unhurried Care Flow.',
    subtitle: 'Sunlit Clinic Corridor',
    description:
      'From booking verification to room assignment, every corridor connects clearly to your assigned specialist — with voice-assisted booking in Kannada, English, and Hindi.',
    image: '/src/assets/images/clinic_corridor_depth_1797868286146.jpg',
    alt: 'Sunlit modern clinic corridor with frosted aqua glass partitions and oak trim',
    icon: HeartPulse,
  },
  {
    id: 'consultation',
    step: '03',
    title: 'Focused Time With Your Doctor.',
    subtitle: 'Private Consultation Rooms',
    description:
      'Private, quiet rooms equipped for unhurried conversations. Once your doctor completes the visit, released prescriptions appear directly in your portal.',
    image: '/src/assets/images/clinic_consultation_room_1797868288064.jpg',
    alt: 'Serene outpatient consultation room with natural daylight, oak desk, and teal chairs',
    icon: Stethoscope,
  },
  {
    id: 'diagnostics',
    step: '04',
    title: 'Diagnostics & Preventive Care.',
    subtitle: 'Preventive & Lab Suite',
    description:
      'Organized spaces for routine checkups, vitals screening, and specialist follow-ups — coordinated under one simple token system.',
    image: '/src/assets/images/clinic_diagnostics_lab_1797868283357.jpg',
    alt: 'Clean modern diagnostic and preventive care suite with soft aqua lighting',
    icon: FlaskConical,
  },
];

interface ClinicScrollHeroProps {
  onBookClick: () => void;
  onExploreClick: () => void;
}

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Scroll-driven 3D cinematic walkthrough across 4 clinic spaces.
 * Uses lightweight compositor-only CSS 3D perspective transforms (no WebGL required),
 * scrubs smoothly forward and reverse, and falls back to a calm static view under
 * prefers-reduced-motion.
 */
export function ClinicScrollHero({ onBookClick, onExploreClick }: ClinicScrollHeroProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const next = clamp(-rect.top / scrollable, 0, 1);
      setProgress(next);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion]);

  const activeIndex = useMemo(() => {
    const count = CLINIC_ZONES.length;
    return Math.min(count - 1, Math.floor(progress * count));
  }, [progress]);

  const jumpToZone = (idx: number) => {
    const el = containerRef.current;
    if (!el) return;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetProgress = idx / (CLINIC_ZONES.length - 1);
    const top = el.getBoundingClientRect().top + window.scrollY + scrollable * targetProgress;
    window.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  // Static accessible layout for reduced motion
  if (reducedMotion) {
    return (
      <section
        id="home"
        className="relative min-h-[82vh] bg-[#091324] text-white overflow-hidden pt-20"
      >
        {!failedImages[CLINIC_ZONES[0].id] && (
          <img
            src={CLINIC_ZONES[0].image}
            alt={CLINIC_ZONES[0].alt}
            referrerPolicy="no-referrer"
            onError={() =>
              setFailedImages((prev) => ({ ...prev, [CLINIC_ZONES[0].id]: true }))
            }
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#091324] via-[#091324]/55 to-[#091324]/35" />

        <div className="relative z-10 max-w-7xl mx-auto px-6 py-20 lg:py-28">
          <div className="max-w-2xl space-y-6">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#7FE0D8]">
              <ShieldCheck className="w-4 h-4" />
              <span>Modern Outpatient Care</span>
            </p>
            <h1 className="font-display font-bold text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.06] tracking-tight text-white">
              Your Health, Our Priority.
            </h1>
            <p className="text-base sm:text-lg text-white/85 leading-relaxed max-w-xl">
              Book clinic tokens online or by voice, track your live queue status, and access
              released prescriptions in one serene digital experience.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={onBookClick}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#091324] bg-white hover:bg-[#EDF7F6] rounded-xl transition-colors cursor-pointer min-h-[48px] whitespace-nowrap"
              >
                <span>Book an Appointment</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onExploreClick}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white glass-dark hover:bg-white/20 rounded-xl transition-colors cursor-pointer min-h-[48px] whitespace-nowrap"
              >
                <span>Explore Our Services</span>
              </button>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CLINIC_ZONES.map((z) => {
              const Icon = z.icon;
              return (
                <div key={z.id} className="glass-dark rounded-2xl p-5 space-y-2">
                  <div className="flex items-center justify-between text-[#7FE0D8]">
                    <Icon className="w-5 h-5" />
                    <span className="font-mono text-xs">{z.step}</span>
                  </div>
                  <p className="font-display font-semibold text-sm text-white">{z.subtitle}</p>
                  <p className="text-xs text-white/75 leading-relaxed">{z.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  const count = CLINIC_ZONES.length;
  const scaled = progress * (count - 1);

  return (
    <div ref={containerRef} id="home" className="relative h-[320vh] bg-[#091324]">
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#091324] cinema-stage">
        {/* Background 3D depth layers */}
        {CLINIC_ZONES.map((zone, idx) => {
          const distance = scaled - idx; // 0 = centered, >0 = passed behind camera, <0 = approaching
          const absDist = Math.abs(distance);

          // Opacity envelope: clean crossfade between neighboring architectural spaces
          const opacity = clamp(1 - Math.max(0, absDist - 0.12) / 0.88, 0, 1);
          // Camera push-in motion along Z-depth using scale + slight Y shift + subtle X tilt
          const scale = 1.04 + clamp(distance, -1, 1) * 0.18 + (1 - opacity) * 0.04;
          const translateY = distance * -22;
          const rotateX = distance * 2.4;

          return (
            <div
              key={zone.id}
              aria-hidden={idx !== activeIndex}
              className="absolute inset-0 will-change-transform"
              style={{
                opacity,
                transform: `perspective(1400px) translate3d(0, ${translateY}px, 0) scale(${scale}) rotateX(${rotateX}deg)`,
                zIndex: idx === activeIndex ? 2 : 1,
                pointerEvents: 'none',
              }}
            >
              {!failedImages[zone.id] ? (
                <img
                  src={zone.image}
                  alt={zone.alt}
                  referrerPolicy="no-referrer"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, [zone.id]: true }))
                  }
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#0F1F38] via-[#133A4A] to-[#0D7A75]" />
              )}
              {/* Soft navy readability scrim */}
              <div className="absolute inset-0 bg-gradient-to-r from-[#091324]/82 via-[#091324]/48 to-[#091324]/25" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#091324]/78 via-transparent to-[#091324]/38" />
            </div>
          );
        })}

        {/* Floating architectural zone text & CTAs */}
        <div className="relative z-10 h-full max-w-7xl mx-auto px-6 flex flex-col justify-between pt-24 pb-10">
          {/* Top-right compact space indicator */}
          <div className="flex justify-end">
            <div className="glass-dark rounded-xl px-4 py-2 text-xs text-white/90 inline-flex items-center gap-2.5">
              <span className="font-mono text-[#7FE0D8] tabular-nums">
                {CLINIC_ZONES[activeIndex].step} / 0{count}
              </span>
              <span className="h-3.5 w-px bg-white/25" aria-hidden="true" />
              <span className="font-medium whitespace-nowrap">
                {CLINIC_ZONES[activeIndex].subtitle}
              </span>
            </div>
          </div>

          {/* Center-left hero headline + scrubbed narrative */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7 relative min-h-[240px] sm:min-h-[260px]">
              {CLINIC_ZONES.map((zone, idx) => {
                const distance = scaled - idx;
                const opacity = clamp(1 - Math.abs(distance) * 1.45, 0, 1);
                const yOffset = distance * -32;
                const isFirst = idx === 0;
                const HeadingTag = isFirst ? 'h1' : 'h2';

                return (
                  <div
                    key={zone.id}
                    className={`absolute bottom-0 left-0 right-0 space-y-4 ${
                      idx === activeIndex ? 'pointer-events-auto' : 'pointer-events-none'
                    }`}
                    style={{
                      opacity,
                      transform: `translate3d(0, ${yOffset}px, 0)`,
                      visibility: opacity < 0.02 ? 'hidden' : 'visible',
                    }}
                  >
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#7FE0D8]">
                      {zone.subtitle}
                    </p>
                    <HeadingTag className="font-display font-bold text-white tracking-tight leading-[1.06] text-[clamp(2.25rem,4.9vw,4.15rem)]">
                      {zone.title}
                    </HeadingTag>
                    <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-xl">
                      {zone.description}
                    </p>
                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        type="button"
                        onClick={onBookClick}
                        className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#091324] bg-white hover:bg-[#EDF7F6] rounded-xl transition-colors cursor-pointer min-h-[46px] whitespace-nowrap"
                      >
                        <span>Book an Appointment</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={onExploreClick}
                        className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white glass-dark hover:bg-white/20 rounded-xl transition-colors cursor-pointer min-h-[46px] whitespace-nowrap"
                      >
                        <span>Explore Our Services</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom-right floating frosted-glass clinic space card & progress rail */}
            <div className="lg:col-span-5 hidden md:flex flex-col items-end gap-4">
              <div className="glass-dark rounded-2xl p-5 w-full max-w-sm space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#7FE0D8]">
                    Clinic Walkthrough
                  </span>
                  <span className="text-[11px] font-mono text-white/70 tabular-nums">
                    {Math.round(progress * 100)}%
                  </span>
                </div>

                <div className="space-y-1.5">
                  {CLINIC_ZONES.map((zone, idx) => {
                    const Icon = zone.icon;
                    const active = idx === activeIndex;
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => jumpToZone(idx)}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-white/18 text-white'
                            : 'text-white/65 hover:text-white hover:bg-white/8'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#7FE0D8]' : ''}`} />
                        <span className="text-xs font-medium flex-1 truncate">
                          {zone.subtitle}
                        </span>
                        <span className="font-mono text-[11px] opacity-80">{zone.step}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Continuous scroll track */}
                <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#7FE0D8] rounded-full transition-[width] duration-75"
                    style={{ width: `${Math.max(4, progress * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom scroll cue */}
          <div className="flex items-center justify-between text-xs text-white/75 pt-2">
            <span className="inline-flex items-center gap-2">
              <ArrowDown className="w-3.5 h-3.5 text-[#7FE0D8]" />
              <span>
                {progress < 0.92
                  ? 'Scroll to tour the clinic spaces'
                  : 'Continue to services & doctors'}
              </span>
            </span>
            <div className="flex md:hidden items-center gap-1.5">
              {CLINIC_ZONES.map((z, idx) => (
                <button
                  key={z.id}
                  type="button"
                  aria-label={`Jump to ${z.subtitle}`}
                  onClick={() => jumpToZone(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === activeIndex ? 'w-6 bg-[#7FE0D8]' : 'w-2 bg-white/35'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
