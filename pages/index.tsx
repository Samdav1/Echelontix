import dynamic from 'next/dynamic';
import React from 'react';

function HomeHeroShell() {
  return (
    <div className="min-h-screen bg-[#070709] text-white flex flex-col font-sans">
      <main className="flex-1 w-full min-h-screen">
        <section className="relative min-h-[90vh] lg:min-h-screen flex items-center justify-center pt-24 pb-16 overflow-hidden bg-[#070709]">
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full z-10 text-center flex flex-col items-center">
            <div className="mb-6 max-w-full">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/5 border border-[#E5A93C]/40 shadow-lg shadow-[#E5A93C]/10 max-w-full">
                <span className="w-2 h-2 rounded-full bg-[#E5A93C] shrink-0" />
                <span className="text-[11px] sm:text-sm font-semibold tracking-wide text-zinc-200 text-center">
                  THE CHRISTMAS GROTTO | DECEMBER 2026
                </span>
              </div>
            </div>

            <h1 className="text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-black font-serif tracking-tight text-white max-w-5xl leading-[1.05] sm:leading-[1.02]">
              WE ELEVATE <br className="hidden sm:inline" />
              <span className="text-gold-metallic">EXPERIENCES.</span>
            </h1>

            <p className="mt-6 text-base sm:text-lg md:text-xl text-zinc-300 max-w-2xl font-light leading-relaxed">
              Your trusted partner in Innovation and event management. from concept to execution, we deliver unforggetable experiences that leave a lasting impact.
            </p>

            <div className="mt-8 sm:mt-10 flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
              <div className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-linear-to-r from-[#E5A93C] to-[#C27803] text-black font-bold text-base sm:text-lg">
                Explore Curated Events
              </div>
              <div className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-white/5 border border-white/15 text-white font-semibold text-base sm:text-lg">
                Host An Event
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

// Load the existing SPA entry client-side to avoid SSR issues with browser APIs
const App = dynamic(() => import('../src/App'), {
  ssr: false,
  loading: () => <HomeHeroShell />,
});

export default function Home() {
  return <App />;
}
