import React, { useMemo } from 'react';
import { Users, Calendar, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { EventItem } from '../../types';

export interface StatisticsSectionProps {
  events?: EventItem[];
}

export const StatisticsSection: React.FC<StatisticsSectionProps> = ({ events = [] }) => {
  const metrics = useMemo(() => {
    const curatedEvents = events.length;
    const totalCapacity = events.reduce((sum, ev) => sum + (ev.maxCapacity || 0), 0);
    const activeCities = new Set(
      events.map((ev) => ev.location.city?.trim()).filter(Boolean)
    ).size;
    const verifiedOrganizers = new Set(
      events.map((ev) => ev.organizer.name?.trim()).filter(Boolean)
    ).size;

    return {
      curatedEvents,
      totalCapacity,
      activeCities,
      verifiedOrganizers,
    };
  }, [events]);

  const stats = [
    {
      label: 'Curated Events',
      value: metrics.curatedEvents.toLocaleString(),
      sub: 'Live experiences listed on Echelontix',
      icon: Calendar,
    },
    {
      label: 'Ticket Capacity',
      value: metrics.totalCapacity.toLocaleString(),
      sub: 'Total verified passes across listings',
      icon: Users,
    },
    {
      label: 'Active Cities',
      value: metrics.activeCities.toLocaleString(),
      sub: 'Cities hosting live events right now',
      icon: MapPin,
    },
    {
      label: 'Verified Organizers',
      value: metrics.verifiedOrganizers.toLocaleString(),
      sub: 'Creators & brands publishing events',
      icon: ShieldCheck,
    },
  ];

  return (
    <section className="py-8 sm:py-10 lg:py-12 bg-[#09090F] border-y border-white/8 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Headline */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-[#E5A93C]/30 text-[#FDE68A] text-xs font-mono uppercase tracking-widest mb-2">
            <Sparkles className="w-3.5 h-3.5 text-[#E5A93C]" />
            Echelon Momentum
          </div>
          <h2 className="text-2xl sm:text-4xl font-black font-serif text-white tracking-tight">
            TRUSTED BY THE <span className="text-gold-metallic">NEXT GENERATION</span>
          </h2>
        </div>

        {/* 4 Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {stats.map((stat, idx) => {
            const Icon = stat.icon;
            return (
              <div
                key={idx}
                className="p-6 sm:p-7 rounded-2xl bg-[#0E0E16] border border-white/10 hover:border-[#E5A93C]/50 sm:hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between group shadow-xl"
              >
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-400">
                    {stat.label}
                  </span>
                  <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-zinc-400 group-hover:text-[#E5A93C] transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>

                <div className="my-2">
                  <span className="text-3xl sm:text-4xl md:text-5xl font-black font-mono text-white tracking-tight group-hover:text-gold-bright transition-colors">
                    {stat.value}
                  </span>
                </div>

                <p className="text-[11px] sm:text-xs text-zinc-400 mt-2 line-clamp-1 font-mono">
                  {stat.sub}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
