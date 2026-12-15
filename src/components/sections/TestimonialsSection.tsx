import React, { useState, useEffect } from 'react';
import { Star, ChevronLeft, ChevronRight, Quote, ShieldCheck, Sparkles } from 'lucide-react';
import { TESTIMONIALS_DATA } from '../../services/mockData';

export const TestimonialsSection: React.FC = () => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isAutoPlay, setIsAutoPlay] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (!isAutoPlay || isPaused) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setCurrentIndex((prev) => (prev + 1) % TESTIMONIALS_DATA.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [isAutoPlay, isPaused]);

  const handlePrev = () => {
    setIsAutoPlay(false);
    setCurrentIndex((prev) => (prev - 1 + TESTIMONIALS_DATA.length) % TESTIMONIALS_DATA.length);
  };

  const handleNext = () => {
    setIsAutoPlay(false);
    setCurrentIndex((prev) => (prev + 1) % TESTIMONIALS_DATA.length);
  };

  return (
    <section className="py-10 sm:py-12 lg:py-14 bg-[#070709] relative overflow-hidden">
      
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-[#E5A93C]/5 blur-[160px] pointer-events-none rounded-full" />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
        
        {/* Eyebrow */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-[#E5A93C]/30 text-[#FDE68A] text-xs font-mono uppercase tracking-widest mb-4">
          <Sparkles className="w-3.5 h-3.5 text-[#E5A93C]" />
          Verified Community Voice
        </div>

        <h2 className="text-3xl sm:text-5xl font-black font-serif text-white tracking-tight mb-12">
          LOVED BY ATTENDEES & <br />
          <span className="text-gold-metallic">TOP PROMOTERS</span>
        </h2>

        {/* Testimonial Card Slider */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="relative bg-[#0E0E18]/95 border border-white/10 rounded-3xl p-6 sm:p-12 shadow-2xl shadow-black/80 [overflow-anchor:none]"
        >
          
          <Quote className="w-12 h-12 text-[#E5A93C]/20 absolute top-6 left-6 pointer-events-none" />

          <div className="grid grid-cols-1 items-center">
            {TESTIMONIALS_DATA.map((item, idx) => {
              const isActive = idx === currentIndex;
              return (
                <div
                  key={item.id}
                  aria-hidden={!isActive}
                  className={`col-start-1 row-start-1 flex flex-col items-center transition-opacity duration-300 ease-out ${
                    isActive
                      ? 'opacity-100 z-10'
                      : 'opacity-0 pointer-events-none select-none z-0'
                  }`}
                >
                  {/* Star Rating */}
                  <div className="flex items-center gap-1.5 mb-6">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className="w-5 h-5 fill-[#E5A93C] text-[#E5A93C]"
                      />
                    ))}
                  </div>

                  {/* Quote text */}
                  <p className="text-lg sm:text-2xl text-zinc-100 font-serif leading-relaxed max-w-3xl mb-8">
                    “{item.comment}”
                  </p>

                  {/* Author Row */}
                  <div className="flex items-center gap-4">
                    <img
                      src={item.authorAvatar}
                      alt={item.authorName}
                      width={56}
                      height={56}
                      decoding="async"
                      className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover border-2 border-[#E5A93C]/60"
                    />
                    <div className="text-left">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-base sm:text-lg font-bold text-white">
                          {item.authorName}
                        </h3>
                        {item.verified && (
                          <span title="Verified Ticket Holder">
                            <ShieldCheck className="w-4 h-4 text-[#E5A93C]" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-300">
                        {item.role} • <span className="text-[#FDE68A]">{item.universityOrCity}</span>
                      </p>
                      <p className="text-[10px] text-zinc-300 font-mono mt-0.5">
                        Attended: {item.eventAttended}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center justify-between mt-8 pt-6 border-t border-white/8">
            <div className="flex items-center gap-1">
              {TESTIMONIALS_DATA.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setIsAutoPlay(false);
                    setCurrentIndex(idx);
                  }}
                  className="min-w-7 min-h-7 flex items-center justify-center cursor-pointer"
                  aria-label={`Go to slide ${idx + 1}`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 rounded-full transition-all duration-300 ${
                      currentIndex === idx ? 'w-7 bg-[#E5A93C]' : 'w-2 bg-white/30 hover:bg-white/50'
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handlePrev}
                className="p-2.5 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition-colors cursor-pointer"
                aria-label="Previous testimonial"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={handleNext}
                className="p-2.5 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition-colors cursor-pointer"
                aria-label="Next testimonial"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

        </div>

      </div>
    </section>
  );
};
