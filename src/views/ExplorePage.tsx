import React, { useEffect, useState } from 'react';
import {
  Search,
  MapPin,
  Filter,
  RotateCcw,
  ArrowUpDown,
  Compass,
  ChevronLeft,
  ChevronRight,
  Radio,
  Clock,
  CalendarClock,
} from 'lucide-react';
import { EventItem } from '../types';
import { EventCard } from '../components/cards/EventCard';
import { Button } from '../components/ui/Button';
import { getEventTimeStatus } from '../utils/formatters';

export interface ExplorePageProps {
  events: EventItem[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  savedEventIds: string[];
  searchQuery: string;
  selectedLocation: string;
  selectedCategory: string;
  selectedDate: string;
  onSearchChange: (q: string) => void;
  onLocationChange: (loc: string) => void;
  onCategoryChange: (cat: string) => void;
  onDateChange: (date: string) => void;
  onSelectEvent: (event: EventItem) => void;
  onQuickBuy: (event: EventItem) => void;
  onToggleSave: (id: string) => void;
}

type ExploreSectionKey = 'all' | 'live' | 'upcoming' | 'past';

export const ExplorePage: React.FC<ExplorePageProps> = ({
  events,
  isLoading = false,
  error = null,
  onRetry,
  savedEventIds,
  searchQuery,
  selectedLocation,
  selectedCategory,
  selectedDate,
  onSearchChange,
  onLocationChange,
  onCategoryChange,
  onDateChange,
  onSelectEvent,
  onQuickBuy,
  onToggleSave,
}) => {
  const eventsPerPage = 12;
  const combinedPreviewLimit = 8;
  const [activeSection, setActiveSection] = useState<ExploreSectionKey>('all');
  const [sortBy, setSortBy] = useState<'trending' | 'date' | 'price_asc' | 'price_desc' | 'rating'>('trending');
  const priceCeiling = React.useMemo(
    () => Math.max(100000, ...events.map((ev) => ev.startingPrice || 0)),
    [events]
  );
  const [maxPrice, setMaxPrice] = useState<number>(priceCeiling);
  const [onlyCampus, setOnlyCampus] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setMaxPrice((prev) => Math.max(prev, priceCeiling));
  }, [priceCeiling]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedLocation, selectedCategory, selectedDate, sortBy, maxPrice, onlyCampus, activeSection]);

  const categories = React.useMemo(() => {
    const base = [
      'Music',
      'Nightlife',
      'Campus',
      'Tech',
      'Comedy',
      'VIP & Luxury',
      'Gaming',
      'Masterclass',
    ];
    const fromEvents = events.map((ev) => ev.category?.trim()).filter(Boolean);
    return ['All Categories', ...Array.from(new Set([...base, ...fromEvents]))];
  }, [events]);

  const locations = React.useMemo(() => {
    const fromEvents = events.map((ev) => ev.location.city?.trim()).filter(Boolean);
    return ['All Locations', ...Array.from(new Set(fromEvents))];
  }, [events]);

  // Filtering Logic
  const filteredEvents = events.filter((event) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = event.title.toLowerCase().includes(q);
      const matchDesc = event.description.toLowerCase().includes(q);
      const matchCat = event.category.toLowerCase().includes(q);
      const matchLoc = event.location.city.toLowerCase().includes(q) || event.location.venue.toLowerCase().includes(q);
      const matchTag = event.tags.some((t) => t.toLowerCase().includes(q));
      if (!matchTitle && !matchDesc && !matchCat && !matchLoc && !matchTag) return false;
    }

    if (selectedCategory && selectedCategory !== 'All Categories' && selectedCategory !== 'All') {
      if (!event.category.toLowerCase().includes(selectedCategory.toLowerCase())) return false;
    }

    if (selectedLocation && selectedLocation !== 'All Locations' && selectedLocation !== 'All') {
      const locClean = selectedLocation.split(' ')[0].toLowerCase();
      if (!event.location.city.toLowerCase().includes(locClean) && !event.location.venue.toLowerCase().includes(locClean)) {
        return false;
      }
    }

    if (onlyCampus && !event.location.isCampus && event.category !== 'Campus') {
      return false;
    }

    if (event.startingPrice > maxPrice) {
      return false;
    }

    return true;
  });

  // Sorting Logic
  const sortedEvents = [...filteredEvents].sort((a, b) => {
    if (sortBy === 'price_asc') return a.startingPrice - b.startingPrice;
    if (sortBy === 'price_desc') return b.startingPrice - a.startingPrice;
    if (sortBy === 'rating') return b.rating - a.rating;
    if (sortBy === 'date') return new Date(a.date).getTime() - new Date(b.date).getTime();
    return b.attendeesCount - a.attendeesCount;
  });

  // Partition into Live, Upcoming, and Past Events
  const liveEvents = sortedEvents.filter((ev) => getEventTimeStatus(ev.date) === 'live');
  const upcomingEvents = sortedEvents.filter((ev) => getEventTimeStatus(ev.date) === 'upcoming');
  const pastEventsBase = sortedEvents.filter((ev) => getEventTimeStatus(ev.date) === 'past');
  const pastEvents =
    sortBy === 'date'
      ? [...pastEventsBase].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      : pastEventsBase;

  const focusedList =
    activeSection === 'live'
      ? liveEvents
      : activeSection === 'upcoming'
      ? upcomingEvents
      : activeSection === 'past'
      ? pastEvents
      : sortedEvents;

  const totalPages = Math.ceil(focusedList.length / eventsPerPage);
  const activePage = Math.min(currentPage, Math.max(totalPages, 1));
  const pageStartIndex = (activePage - 1) * eventsPerPage;
  const paginatedEvents = focusedList.slice(pageStartIndex, pageStartIndex + eventsPerPage);

  const handleResetFilters = () => {
    onSearchChange('');
    onLocationChange('All Locations');
    onCategoryChange('All Categories');
    onDateChange('all');
    setMaxPrice(priceCeiling);
    setOnlyCampus(false);
    setActiveSection('all');
  };

  const renderEventsGrid = (items: EventItem[]) => (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-6">
      {items.map((event) => (
        <EventCard
          key={event.id}
          event={event}
          isSaved={savedEventIds.includes(event.id)}
          onToggleSave={onToggleSave}
          onSelectEvent={onSelectEvent}
          onQuickBuy={onQuickBuy}
        />
      ))}
    </div>
  );

  const sectionMeta: Record<
    Exclude<ExploreSectionKey, 'all'>,
    {
      title: string;
      eyebrow: string;
      emptyText: string;
      badgeClass: string;
      icon: React.ReactNode;
    }
  > = {
    live: {
      title: 'Live Events',
      eyebrow: 'Happening Today',
      emptyText: 'No events are live right now — check out upcoming experiences below.',
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      icon: <Radio className="w-4 h-4 text-emerald-400" />,
    },
    upcoming: {
      title: 'Upcoming Events',
      eyebrow: 'Coming Soon',
      emptyText: 'No upcoming events match your current filters.',
      badgeClass: 'bg-[#E5A93C]/15 text-[#FDE68A] border-[#E5A93C]/30',
      icon: <CalendarClock className="w-4 h-4 text-[#E5A93C]" />,
    },
    past: {
      title: 'Past Events',
      eyebrow: 'Previous Experiences',
      emptyText: 'No past events match your current filters.',
      badgeClass: 'bg-zinc-500/15 text-zinc-300 border-white/15',
      icon: <Clock className="w-4 h-4 text-zinc-400" />,
    },
  };

  return (
    <div className="pt-24 sm:pt-28 pb-28 sm:pb-24 max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 overflow-x-clip">
      
      {/* Top Header Banner */}
      <div className="mb-6 sm:mb-8">
        <div className="flex items-center gap-2 text-[10px] sm:text-xs font-mono uppercase text-[#E5A93C] tracking-widest mb-1.5 sm:mb-2">
          <Compass className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span>Curated Event Directory</span>
        </div>
        <h1 className="text-2xl sm:text-4xl md:text-5xl font-black font-serif text-white tracking-tight">
          EXPLORE <span className="text-gold-metallic">LIVE EXPERIENCES</span>
        </h1>
        <p className="text-zinc-400 text-xs sm:text-base mt-1">
          {sortedEvents.length} curated event{sortedEvents.length === 1 ? '' : 's'} • {liveEvents.length} live now • {upcomingEvents.length} upcoming • {pastEvents.length} past
        </p>
      </div>

      {/* Main Search and Fast Filter Strip */}
      <div className="bg-[#0E0E16] rounded-xl sm:rounded-2xl border border-white/10 p-3 sm:p-4 mb-5 sm:mb-6 shadow-xl space-y-3 sm:space-y-4">
        
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3">
          {/* Keyword search input */}
          <div className="md:col-span-5 flex items-center bg-[#151522] rounded-xl border border-white/8 px-3.5 py-2.5">
            <Search className="w-4 h-4 text-[#E5A93C] mr-2.5 shrink-0" />
            <input
              type="text"
              aria-label="Search events by artist, venue, or name"
              placeholder="Search by artist, venue, rave name..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full bg-transparent text-white text-base sm:text-sm focus:outline-none"
            />
          </div>

          {/* Location Select */}
          <div className="md:col-span-3 flex items-center bg-[#151522] rounded-xl border border-white/8 px-3 py-2.5">
            <MapPin className="w-4 h-4 text-[#E5A93C] mr-2 shrink-0" />
            <select
              aria-label="Filter events by location"
              value={selectedLocation}
              onChange={(e) => onLocationChange(e.target.value)}
              className="w-full bg-transparent text-white text-xs focus:outline-none cursor-pointer"
            >
              {locations.map((l, idx) => (
                <option key={idx} value={l} className="bg-[#0E0E16] text-white">
                  {l}
                </option>
              ))}
            </select>
          </div>

          {/* Sort By Select */}
          <div className="md:col-span-4 flex items-center bg-[#151522] rounded-xl border border-white/8 px-3 py-2.5">
            <ArrowUpDown className="w-4 h-4 text-[#E5A93C] mr-2 shrink-0" />
            <select
              aria-label="Sort events"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'trending' | 'date' | 'price_asc' | 'price_desc' | 'rating')}
              className="w-full bg-transparent text-white text-xs focus:outline-none cursor-pointer"
            >
              <option value="trending" className="bg-[#0E0E16]">🔥 Most Popular / Trending</option>
              <option value="date" className="bg-[#0E0E16]">📅 Date: Soonest First</option>
              <option value="price_asc" className="bg-[#0E0E16]">💰 Price: Low to High</option>
              <option value="price_desc" className="bg-[#0E0E16]">👑 Price: High to Low (VIP)</option>
              <option value="rating" className="bg-[#0E0E16]">⭐ Highest Rated (5.0)</option>
            </select>
          </div>
        </div>

        {/* Category Horizontal Chips */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/6 overflow-x-auto custom-scrollbar">
          <div className="flex items-center gap-1.5 flex-nowrap">
            {categories.map((cat, idx) => (
              <button
                key={idx}
                onClick={() => onCategoryChange(cat)}
                className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  (selectedCategory === cat || (cat === 'All Categories' && (!selectedCategory || selectedCategory === 'All')))
                    ? 'bg-[#E5A93C] text-black font-bold'
                    : 'bg-white/5 text-zinc-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Reset Filters button */}
          <button
            type="button"
            aria-label="Reset all filters"
            onClick={handleResetFilters}
            className="flex items-center gap-1 text-[11px] sm:text-xs text-zinc-300 hover:text-[#E5A93C] whitespace-nowrap px-2 py-1 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Reset Filters</span>
          </button>
        </div>

      </div>

      {/* Section Switcher Bar: All / Live / Upcoming / Past */}
      <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-2 mb-6 sm:mb-8">
        {[
          { key: 'all' as const, label: `All Sections (${sortedEvents.length})` },
          { key: 'live' as const, label: `Live Now (${liveEvents.length})`, dot: true },
          { key: 'upcoming' as const, label: `Upcoming (${upcomingEvents.length})` },
          { key: 'past' as const, label: `Past Events (${pastEvents.length})` },
        ].map((tab) => {
          const isActive = activeSection === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveSection(tab.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer border ${
                isActive
                  ? 'bg-linear-to-r from-[#E5A93C] to-[#C27803] text-black border-[#FDE68A]/50 shadow-lg shadow-[#E5A93C]/20'
                  : 'bg-[#0E0E16] text-zinc-300 hover:text-white border-white/10 hover:border-white/25'
              }`}
            >
              {tab.dot && (
                <span
                  className={`w-2 h-2 rounded-full ${
                    isActive ? 'bg-black animate-ping' : 'bg-emerald-400 animate-ping'
                  }`}
                />
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-6">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-[#0E0E16] border border-white/10 overflow-hidden animate-pulse"
            >
              <div className="h-36 sm:h-48 bg-white/5" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-1/3 bg-white/10 rounded" />
                <div className="h-4 w-3/4 bg-white/10 rounded" />
                <div className="h-3 w-1/2 bg-white/5 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : error && events.length === 0 ? (
        <div className="py-16 text-center bg-[#0E0E16] rounded-3xl border border-rose-500/20 p-8 max-w-lg mx-auto">
          <Filter className="w-12 h-12 text-rose-400 mx-auto mb-3 opacity-80" />
          <h3 className="text-xl font-bold text-white font-serif mb-2">Unable to load live events</h3>
          <p className="text-xs text-zinc-400 mb-6 leading-relaxed">{error}</p>
          {onRetry && (
            <Button variant="gold" size="md" onClick={onRetry}>
              Retry
            </Button>
          )}
        </div>
      ) : sortedEvents.length === 0 ? (
        <div className="py-20 text-center bg-[#0E0E16] rounded-3xl border border-white/10 p-8 max-w-lg mx-auto">
          <Filter className="w-12 h-12 text-[#E5A93C] mx-auto mb-3 opacity-70" />
          <h3 className="text-xl font-bold text-white font-serif mb-2">No Matching Events Found</h3>
          <p className="text-xs text-zinc-400 mb-6 leading-relaxed">
            We couldn't find any events matching your selected search criteria. Try clearing some filters or searching for other cities.
          </p>
          <Button variant="gold" size="md" onClick={handleResetFilters}>
            Clear All Filters
          </Button>
        </div>
      ) : activeSection === 'all' ? (
        <div className="space-y-12">
          {(['live', 'upcoming', 'past'] as const).map((sectionKey) => {
            const list =
              sectionKey === 'live'
                ? liveEvents
                : sectionKey === 'upcoming'
                ? upcomingEvents
                : pastEvents;
            const meta = sectionMeta[sectionKey];
            const previewItems =
              sectionKey === 'live' ? list : list.slice(0, combinedPreviewLimit);

            return (
              <section key={sectionKey} className="space-y-4 sm:space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-white/8">
                  <div>
                    <div className="flex items-center gap-2 text-[10px] sm:text-xs font-mono uppercase tracking-widest text-zinc-400 mb-1">
                      {meta.icon}
                      <span>{meta.eyebrow}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl sm:text-2xl font-black font-serif text-white">
                        {meta.title}
                      </h2>
                      <span
                        className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}
                      >
                        {list.length}
                      </span>
                    </div>
                  </div>

                  {sectionKey !== 'live' && list.length > combinedPreviewLimit && (
                    <button
                      type="button"
                      onClick={() => setActiveSection(sectionKey)}
                      className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#E5A93C] hover:underline cursor-pointer"
                    >
                      <span>View all {meta.title} ({list.length})</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {list.length === 0 ? (
                  <div className="rounded-2xl bg-[#0E0E16]/70 border border-white/8 px-4 py-5 text-xs sm:text-sm text-zinc-400">
                    {meta.emptyText}
                  </div>
                ) : (
                  renderEventsGrid(previewItems)
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-white/8">
            <div>
              <div className="flex items-center gap-2 text-[10px] sm:text-xs font-mono uppercase tracking-widest text-zinc-400 mb-1">
                {sectionMeta[activeSection].icon}
                <span>{sectionMeta[activeSection].eyebrow}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-black font-serif text-white">
                  {sectionMeta[activeSection].title}
                </h2>
                <span
                  className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${sectionMeta[activeSection].badgeClass}`}
                >
                  {focusedList.length}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveSection('all')}
              className="text-xs font-mono text-[#E5A93C] hover:underline cursor-pointer"
            >
              Show All Sections
            </button>
          </div>

          {focusedList.length === 0 ? (
            <div className="py-16 text-center bg-[#0E0E16] rounded-3xl border border-white/10 p-8 max-w-lg mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-3">
                {sectionMeta[activeSection].icon}
              </div>
              <h3 className="text-lg font-bold text-white font-serif mb-2">
                No {sectionMeta[activeSection].title}
              </h3>
              <p className="text-xs text-zinc-400 mb-6 leading-relaxed">
                {sectionMeta[activeSection].emptyText}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {activeSection !== 'upcoming' && upcomingEvents.length > 0 && (
                  <Button variant="gold" size="sm" onClick={() => setActiveSection('upcoming')}>
                    Browse Upcoming ({upcomingEvents.length})
                  </Button>
                )}
                <Button variant="glass" size="sm" onClick={() => setActiveSection('all')}>
                  Show All Sections
                </Button>
              </div>
            </div>
          ) : (
            renderEventsGrid(paginatedEvents)
          )}

          {totalPages > 1 && (
            <nav className="mt-8 flex flex-wrap items-center justify-center gap-2" aria-label="Event pages">
              <button
                type="button"
                onClick={() => setCurrentPage(activePage - 1)}
                disabled={activePage === 1}
                aria-label="Previous page"
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-[#E5A93C]/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>

              {Array.from({ length: totalPages }, (_, index) => {
                const page = index + 1;
                const isCurrentPage = page === activePage;
                return (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    aria-label={`Page ${page}`}
                    aria-current={isCurrentPage ? 'page' : undefined}
                    className={`h-9 min-w-9 rounded-lg border px-3 text-xs font-bold transition-colors cursor-pointer ${
                      isCurrentPage
                        ? 'border-[#E5A93C] bg-[#E5A93C] text-black'
                        : 'border-white/10 text-zinc-300 hover:border-[#E5A93C]/50 hover:text-white'
                    }`}
                  >
                    {page}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setCurrentPage(activePage + 1)}
                disabled={activePage === totalPages}
                aria-label="Next page"
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:border-[#E5A93C]/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </div>
      )}

    </div>
  );
};
