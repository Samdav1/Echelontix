import React from 'react';
import { EventItem } from '../types';
import { HeroSection } from '../components/sections/HeroSection';
import { SmartSearch } from '../components/sections/SmartSearch';
import { WhyEchelontix } from '../components/sections/WhyEchelontix';
import { FeaturedEvents } from '../components/sections/FeaturedEvents';
import { CategoriesSection } from '../components/sections/CategoriesSection';
import { CommunitySection } from '../components/sections/CommunitySection';
import { OrganizerCTA } from '../components/sections/OrganizerCTA';
import { TestimonialsSection } from '../components/sections/TestimonialsSection';
import { StatisticsSection } from '../components/sections/StatisticsSection';
import { NewsletterSection } from '../components/sections/NewsletterSection';
import { isEventPast } from '../utils/formatters';

export interface HomePageProps {
  events: EventItem[];
  isOrganizer?: boolean;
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
  onNavigate: (tab: string) => void;
  onOpenCreateEvent: () => void;
  onOpenOrganizerSignUp: () => void;
  onStartSellingClick?: () => void;
  onOpenJoinCommunity: () => void;
  onOpenScannerDemo: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  events,
  isOrganizer = false,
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
  onNavigate,
  onOpenCreateEvent,
  onOpenOrganizerSignUp,
  onStartSellingClick,
  onOpenJoinCommunity,
  onOpenScannerDemo,
}) => {
  const handleHostClick = onStartSellingClick || onOpenCreateEvent;
  const upcomingEvents = events.filter((event) => !isEventPast(event.date));
  const christmasGrottoEvent = events.find(
    (ev) =>
      ev.title.toLowerCase().includes('christmas grotto') ||
      ev.slug.toLowerCase().includes('christmas-grotto')
  );

  return (
    <div className="w-full">
      {/* Component 2: Hero Section */}
      <HeroSection
        liveEventCount={upcomingEvents.length}
        featuredEventTitle={upcomingEvents[0]?.title}
        featuredPillText="THE CHRISTMAS GROTTO | DECEMBER 2026"
        canOpenFeaturedEvent={Boolean(christmasGrottoEvent)}
        onExploreClick={() => onNavigate('explore')}
        onOrganizerClick={isOrganizer ? handleHostClick : onOpenOrganizerSignUp}
        onOpenFeaturedEvent={() => {
          if (christmasGrottoEvent) onSelectEvent(christmasGrottoEvent);
        }}
      />

      {/* Component 3: Smart Search */}
      <SmartSearch
        events={upcomingEvents}
        searchQuery={searchQuery}
        selectedLocation={selectedLocation}
        selectedCategory={selectedCategory}
        selectedDate={selectedDate}
        onSearchChange={onSearchChange}
        onLocationChange={onLocationChange}
        onCategoryChange={onCategoryChange}
        onDateChange={onDateChange}
        onSelectEvent={onSelectEvent}
        onExecuteSearch={() => onNavigate('explore')}
      />

      {/* Component 5: Featured Events (Netflix-inspired) */}
      <FeaturedEvents
        events={events}
        isLoading={isLoading}
        error={error}
        onRetry={onRetry}
        savedEventIds={savedEventIds}
        onToggleSave={onToggleSave}
        onSelectEvent={onSelectEvent}
        onQuickBuy={onQuickBuy}
        onViewAllClick={() => onNavigate('explore')}
      />

      {/* Component 4: Why Echelontix */}
      <div className="cv-auto">
        <WhyEchelontix />
      </div>

      {/* Component 6: Categories Bento Grid */}
      <div className="cv-auto">
        <CategoriesSection
          events={upcomingEvents}
          onSelectCategory={(cat) => {
            onCategoryChange(cat);
            onNavigate('explore');
          }}
        />
      </div>

      {/* Component 7: Community */}
      <div className="cv-auto">
        <CommunitySection
          onJoinCommunityClick={onOpenJoinCommunity}
        />
      </div>

      {/* Component 8: Organizer CTA */}
      <div className="cv-auto">
        <OrganizerCTA
          onStartSellingClick={handleHostClick}
          onOpenScannerDemo={onOpenScannerDemo}
        />
      </div>

      {/* Component 10: Statistics */}
      <div className="cv-auto">
        <StatisticsSection events={events} />
      </div>

      {/* Component 9: Testimonials */}
      <div className="cv-auto">
        <TestimonialsSection />
      </div>

      {/* Component 11: Newsletter */}
      <div className="cv-auto">
        <NewsletterSection />
      </div>
    </div>
  );
};
