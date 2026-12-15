import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  Ticket, 
  Heart, 
  Clock, 
  Calendar, 
  MapPin, 
  QrCode, 
  Download, 
  CreditCard, 
  User, 
  Sparkles, 
  Share2,
  ExternalLink,
  ShieldCheck,
  Sparkles as SparklesIcon,
  UserCog,
  Check,
  Copy
} from 'lucide-react';
import { EventItem, PurchasedTicket, UserProfile } from '../types';
import { formatNaira, formatDate } from '../utils/formatters';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { EventCard } from '../components/cards/EventCard';
import { EventCalendarView } from '../components/calendar/EventCalendarView';
import { DigitalTicketPass } from '../components/shared/DigitalTicketPass';
import { downloadTicketPassPdf } from '../utils/ticketPassExport';
import {
  ApiError,
  addUserInterests,
  getInterestedEvents,
  isApiConfigured,
  updateUserProfile,
} from '../services/api';

const AVAILABLE_INTERESTS = [
  'Sports',
  'Music',
  'Technology',
  'Art',
  'Rave',
  'Gaming',
  'Fashion',
  'Food',
  'Meet & Greet',
];

export interface UserDashboardPageProps {
  currentUser: UserProfile | null;
  purchasedTickets: PurchasedTicket[];
  savedEvents: EventItem[];
  allEvents?: EventItem[];
  onSelectEvent: (event: EventItem) => void;
  onQuickBuy: (event: EventItem) => void;
  onToggleSave: (id: string) => void;
  onOpenScanner: () => void;
  onProfileUpdated?: (updatedUser: UserProfile) => void;
}

export const UserDashboardPage: React.FC<UserDashboardPageProps> = ({
  currentUser,
  purchasedTickets,
  savedEvents,
  allEvents = [],
  onSelectEvent,
  onQuickBuy,
  onToggleSave,
  onOpenScanner,
  onProfileUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'tickets' | 'calendar' | 'saved' | 'history'>('tickets');
  const [selectedTicket, setSelectedTicket] = useState<PurchasedTicket | null>(
    purchasedTickets[0] || null
  );
  const [userInterests, setUserInterests] = useState<string[]>(currentUser?.interests || []);
  const [recommendedEvents, setRecommendedEvents] = useState<EventItem[]>([]);
  const [isInterestsOpen, setIsInterestsOpen] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [isSavingInterests, setIsSavingInterests] = useState(false);
  const [interestError, setInterestError] = useState('');

  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: currentUser?.name || '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    address: currentUser?.address || '',
  });
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [copiedToken, setCopiedToken] = useState(false);
  const [isDownloadingPass, setIsDownloadingPass] = useState(false);

  const getEventTierPrices = (eventId: string) =>
    allEvents.find((e) => e.id === eventId)?.ticketTiers.map((t) => t.price);

  const handleDownloadTicketPass = async (ticket: PurchasedTicket) => {
    if (isDownloadingPass) return;
    setIsDownloadingPass(true);
    try {
      await downloadTicketPassPdf(ticket, getEventTierPrices(ticket.eventId));
    } catch (err) {
      console.error('Failed to generate ticket PDF:', err);
    } finally {
      setIsDownloadingPass(false);
    }
  };

  const handleCopyToken = (token: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(token).then(() => {
        setCopiedToken(true);
        setTimeout(() => setCopiedToken(false), 2000);
      }).catch(() => {});
    }
  };

  React.useEffect(() => {
    if (purchasedTickets.length > 0 && (!selectedTicket || !purchasedTickets.some((t) => t.ticketId === selectedTicket.ticketId))) {
      setSelectedTicket(purchasedTickets[0]);
    }
  }, [purchasedTickets, selectedTicket]);

  React.useEffect(() => {
    if (!currentUser) return;
    setProfileForm({
      name: currentUser.name || '',
      email: currentUser.email || '',
      phone: currentUser.phone || '',
      address: currentUser.address || '',
    });

    if (isApiConfigured()) {
      getInterestedEvents()
        .then(({ interests, events }) => {
          setUserInterests(interests);
          setSelectedInterests(interests);
          setRecommendedEvents(events);
        })
        .catch(() => {
          // Ignore optional recommendations failure
        });
    }
  }, [currentUser]);

  const handleSaveInterests = async () => {
    if (selectedInterests.length === 0) return;
    setIsSavingInterests(true);
    setInterestError('');
    try {
      if (isApiConfigured()) {
        await addUserInterests(selectedInterests);
        const refreshed = await getInterestedEvents(true).catch(() => ({
          interests: selectedInterests,
          events: recommendedEvents,
        }));
        setUserInterests(refreshed.interests.length > 0 ? refreshed.interests : selectedInterests);
        setRecommendedEvents(refreshed.events);
      } else {
        setUserInterests(selectedInterests);
      }
      setIsInterestsOpen(false);
    } catch (err) {
      setInterestError(
        err instanceof ApiError ? err.message : 'Could not save your interests.'
      );
    } finally {
      setIsSavingInterests(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setIsSavingProfile(true);
    setProfileError('');
    try {
      if (isApiConfigured()) {
        await updateUserProfile({
          name: profileForm.name.trim(),
          email: profileForm.email.trim(),
          phone: profileForm.phone.trim(),
          address: profileForm.address.trim(),
          brandName: currentUser.brandname || currentUser.organizationName,
          isOrganizer: currentUser.role === 'organizer',
        });
      }
      onProfileUpdated?.({
        ...currentUser,
        name: profileForm.name.trim(),
        email: profileForm.email.trim(),
        phone: profileForm.phone.trim(),
        address: profileForm.address.trim(),
      });
      setIsEditProfileOpen(false);
    } catch (err) {
      setProfileError(
        err instanceof ApiError ? err.message : 'Could not update profile.'
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  return (
    <div className="pt-28 pb-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      
      {/* Profile Header Bar */}
      <div className="bg-[#0E0E16] rounded-3xl border border-white/10 p-6 sm:p-8 mb-8 shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="relative">
            <img
              src={currentUser?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?q=80&w=200&auto=format&fit=crop'}
              alt="User"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[#E5A93C]/60"
            />
            {!currentUser && (
              <span className="absolute -bottom-1 -right-1 text-[9px] px-1.5 py-0.5 bg-[#E5A93C] text-black font-mono font-bold rounded-md shadow">
                GUEST
              </span>
            )}
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold font-serif text-white">
                {currentUser?.name || (purchasedTickets[0]?.holderName ? `${purchasedTickets[0].holderName}` : 'Guest Explorer')}
              </h1>
              <span title="Verified VIP Passholder">
                <ShieldCheck className="w-4 h-4 text-[#E5A93C]" />
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              {currentUser?.email || (purchasedTickets[0]?.holderEmail ? `${purchasedTickets[0].holderEmail} • Device Passes` : 'Temporary Device Session (No login required)')}
            </p>
            {currentUser?.campus ? (
              <span className="inline-block text-[11px] px-2.5 py-0.5 rounded-md bg-[#E5A93C]/15 text-[#FDE68A] font-mono mt-2">
                🎓 {currentUser.campus}
              </span>
            ) : !currentUser ? (
              <div className="flex items-center gap-2 mt-2">
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
                  ● Passes saved to this browser
                </span>
              </div>
            ) : null}
            {currentUser && (
              <div className="flex flex-wrap items-center gap-2 mt-2.5">
                <button
                  type="button"
                  onClick={() => setIsInterestsOpen(true)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-[#E5A93C]/15 border border-[#E5A93C]/30 text-[#FDE68A] hover:bg-[#E5A93C]/25 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Heart className="w-3 h-3" />
                  <span>{userInterests.length > 0 ? `Interests (${userInterests.length})` : 'Set Interests'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(true)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300 hover:text-white hover:bg-white/10 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <UserCog className="w-3 h-3" />
                  <span>Edit Profile</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Quick Tabs */}
        <div className="flex items-center gap-1.5 sm:gap-2 bg-[#141420] p-1.5 rounded-2xl border border-white/8 w-full sm:w-auto overflow-x-auto custom-scrollbar">
          <button
            onClick={() => setActiveTab('tickets')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'tickets'
                ? 'bg-[#E5A93C] text-black shadow-md'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            🎟️ My Passes ({purchasedTickets.length})
          </button>
          <button
            onClick={() => setActiveTab('calendar')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'calendar'
                ? 'bg-[#E5A93C] text-black shadow-md'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Event Calendar</span>
          </button>
          <button
            onClick={() => setActiveTab('saved')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'saved'
                ? 'bg-[#E5A93C] text-black shadow-md'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            ❤️ Saved ({savedEvents.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'history'
                ? 'bg-[#E5A93C] text-black shadow-md'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            📜 Receipts
          </button>
        </div>
      </div>

      {/* Tab 1: My Passes / Tickets */}
      {activeTab === 'tickets' && (
        <div>
          {purchasedTickets.length === 0 ? (
            <div className="py-20 text-center bg-[#0E0E16] rounded-3xl border border-white/10 p-8 max-w-md mx-auto">
              <Ticket className="w-12 h-12 text-[#E5A93C] mx-auto mb-3 opacity-60" />
              <h3 className="text-lg font-bold text-white font-serif mb-1">No Active Tickets Yet</h3>
              <p className="text-xs text-zinc-400 mb-6">
                You haven't purchased any tickets yet. Explore curated events and secure your VIP access.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              
              {/* Left Column: List of purchased passes (7 cols) */}
              <div className="lg:col-span-7 space-y-4">
                <h3 className="text-sm font-bold  font-serif uppercase tracking-wider text-zinc-400">
                  Select A Pass To Present At The Gate
                </h3>

                {purchasedTickets.map((ticket) => {
                  const isSelected = selectedTicket?.ticketId === ticket.ticketId;
                  return (
                    <div
                      key={ticket.ticketId}
                      onClick={() => setSelectedTicket(ticket)}
                      className={`p-5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-4 ${
                        isSelected
                          ? 'bg-[#181828] border-[#E5A93C] shadow-lg shadow-[#E5A93C]/10 ring-1 ring-[#E5A93C]'
                          : 'bg-[#0E0E16] border-white/8 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <img
                          src={ticket.eventImage}
                          alt={ticket.eventTitle}
                          className="w-16 h-16 rounded-xl object-cover shrink-0 border border-white/10"
                        />
                        <div>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-[#E5A93C]/20 text-[#FDE68A] font-mono font-bold">
                            {ticket.tierName}
                          </span>
                          <h4 className="text-sm sm:text-base font-bold text-white font-serif line-clamp-1 mt-1">
                            {ticket.eventTitle}
                          </h4>
                          <p className="text-xs text-zinc-400">
                            {formatDate(ticket.eventDate)} • {ticket.eventTime}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-xs font-mono font-bold text-zinc-400 block">{ticket.ticketId}</span>
                        <span className="text-[10px] text-emerald-400 font-mono font-bold uppercase">
                          ● Valid Pass
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right Column: Luxury Dynamic Digital Access Pass (5 cols) */}
              <div className="lg:col-span-5">
                {selectedTicket && (
                  <div className="lg:sticky lg:top-28 space-y-4">
                    <DigitalTicketPass
                      ticket={selectedTicket}
                      allTierPrices={getEventTierPrices(selectedTicket.eventId)}
                    />

                    {/* Download & Copy Token Buttons */}
                    <div className="flex gap-2 max-w-[390px] mx-auto">
                      <Button
                        size="sm"
                        variant="glass"
                        onClick={() => void handleDownloadTicketPass(selectedTicket)}
                        isLoading={isDownloadingPass}
                        leftIcon={<Download className="w-3.5 h-3.5" />}
                        className="flex-1 text-xs cursor-pointer whitespace-nowrap"
                      >
                        {isDownloadingPass ? 'Exporting PDF...' : 'Download Pass (PDF)'}
                      </Button>
                      <Button
                        size="sm"
                        variant="gold"
                        onClick={() => handleCopyToken(selectedTicket.ticketId)}
                        leftIcon={copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        className="flex-1 text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        {copiedToken ? 'Token Copied' : 'Copy Token'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

            </div>
          )}
        </div>
      )}

      {/* Tab 2: Event Calendar Schedule */}
      {activeTab === 'calendar' && (
        <EventCalendarView
          mode="user"
          allEvents={allEvents}
          userTickets={purchasedTickets}
          savedEvents={savedEvents}
          onSelectEvent={onSelectEvent}
          onOpenScanner={onOpenScanner}
        />
      )}

      {/* Tab 3: Saved Wishlist */}
      {activeTab === 'saved' && (
        <div>
          {savedEvents.length === 0 ? (
            <div className="py-20 text-center bg-[#0E0E16] rounded-3xl border border-white/10 p-8 max-w-md mx-auto">
              <Heart className="w-12 h-12 text-[#E5A93C] mx-auto mb-3 opacity-60" />
              <h3 className="text-lg font-bold text-white font-serif mb-1">No Saved Events</h3>
              <p className="text-xs text-zinc-400">
                Click the heart icon on any event card to save it for later.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {savedEvents.map((ev) => (
                <EventCard
                  key={ev.id}
                  event={ev}
                  isSaved={true}
                  onToggleSave={onToggleSave}
                  onSelectEvent={onSelectEvent}
                  onQuickBuy={onQuickBuy}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Receipts & Payment History */}
      {activeTab === 'history' && (
        <div className="bg-[#0E0E16] rounded-3xl border border-white/10 p-6 shadow-xl space-y-4">
          <h3 className="text-base font-bold text-white font-serif mb-2">Order Receipts & Invoices</h3>
          
          <div className="space-y-3">
            {purchasedTickets.length === 0 ? (
              <p className="text-xs text-zinc-400">No purchase receipts yet.</p>
            ) : (
              purchasedTickets.map((rc) => (
                <div key={rc.ticketId} className="p-4 rounded-xl bg-white/5 border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold text-[#FDE68A]">{rc.orderId}</span>
                      <span className="text-[10px] text-zinc-400 font-mono">{formatDate(rc.purchaseDate)}</span>
                      <span
                        className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${
                          rc.status === 'used'
                            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                            : 'bg-[#E5A93C]/15 border-[#E5A93C]/30 text-[#FDE68A]'
                        }`}
                      >
                        {rc.status === 'used' ? 'Verified / Used' : 'Active Pass'}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-white mt-0.5">{rc.eventTitle}</h4>
                    <p className="text-xs text-zinc-400">{rc.tierName} (×{rc.quantity}) • Pass {rc.ticketId}</p>
                  </div>

                  <div className="text-right flex items-center gap-3">
                    <span className="text-base font-mono font-bold text-white">
                      {formatNaira(rc.pricePaid)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Recommended Events based on Backend Interests */}
      {currentUser && recommendedEvents.length > 0 && (
        <div className="mt-10 pt-8 border-t border-white/10">
          <div className="flex items-center justify-between mb-5">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-[#E5A93C] block">
                Tailored For Your Interests
              </span>
              <h3 className="text-xl font-bold font-serif text-white">Recommended For You</h3>
            </div>
            <button
              type="button"
              onClick={() => setIsInterestsOpen(true)}
              className="text-xs font-mono text-[#E5A93C] hover:underline cursor-pointer"
            >
              Update Interests
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {recommendedEvents.map((ev) => (
              <EventCard
                key={ev.id}
                event={ev}
                isSaved={savedEvents.some((s) => s.id === ev.id)}
                onToggleSave={onToggleSave}
                onSelectEvent={onSelectEvent}
                onQuickBuy={onQuickBuy}
              />
            ))}
          </div>
        </div>
      )}

      {/* Update Interests Modal */}
      <Modal
        isOpen={isInterestsOpen}
        onClose={() => setIsInterestsOpen(false)}
        title="Select Your Interests"
        subtitle="Personalize your event recommendations across Echelontix."
        maxWidth="xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {AVAILABLE_INTERESTS.map((interest) => {
              const active = selectedInterests.includes(interest);
              return (
                <button
                  type="button"
                  key={interest}
                  onClick={() =>
                    setSelectedInterests((prev) =>
                      prev.includes(interest)
                        ? prev.filter((item) => item !== interest)
                        : [...prev, interest]
                    )
                  }
                  className={`p-3 rounded-xl border text-left text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                    active
                      ? 'bg-[#E5A93C]/20 border-[#E5A93C] text-white'
                      : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  <span>{interest}</span>
                  {active && <Check className="w-3.5 h-3.5 text-[#E5A93C]" />}
                </button>
              );
            })}
          </div>
          {interestError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
              {interestError}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <Button type="button" variant="ghost" onClick={() => setIsInterestsOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="gold"
              isLoading={isSavingInterests}
              disabled={selectedInterests.length === 0}
              onClick={handleSaveInterests}
            >
              Save Interests
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Profile Modal */}
      <Modal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        title="Update Profile"
        subtitle="Keep your attendee contact information up to date."
        maxWidth="lg"
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <Input
            label="Full Name"
            value={profileForm.name}
            onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
            required
          />
          <Input
            label="Email Address"
            type="email"
            value={profileForm.email}
            onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
            required
          />
          <Input
            label="Phone Number"
            value={profileForm.phone}
            onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
            required
          />
          <Input
            label="Address"
            value={profileForm.address}
            onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
            required
          />
          {profileError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
              {profileError}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <Button type="button" variant="ghost" onClick={() => setIsEditProfileOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" isLoading={isSavingProfile}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

    </div>
  );
};
