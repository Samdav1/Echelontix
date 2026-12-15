import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { 
  TrendingUp, 
  Ticket, 
  Users, 
  Eye, 
  QrCode, 
  PlusCircle, 
  Download, 
  CheckCircle2, 
  Clock, 
  ArrowUpRight, 
  Calendar, 
  Building2,
  Sparkles,
  Search,
  Activity,
  Zap,
  Globe,
  Radio,
  CreditCard,
  ChevronRight,
  Pencil,
  Trash2,
  UserCog
} from 'lucide-react';
import { EventItem, UserProfile } from '../types';
import { formatNaira, formatDate } from '../utils/formatters';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { EventCalendarView } from '../components/calendar/EventCalendarView';
import { LiveTrafficAnalytics } from '../components/dashboard/LiveTrafficAnalytics';
import { EditEventModal } from '../components/shared/EditEventModal';
import { ApiError, isApiConfigured, updateUserProfile } from '../services/api';

export interface OrganizerDashboardPageProps {
  currentUser: UserProfile | null;
  events: EventItem[];
  dashboardMetrics?: {
    totalRevenue: number;
    totalTickets: number;
    events: EventItem[];
  };
  isLoading?: boolean;
  onOpenCreateEvent: () => void;
  onOpenScanner: () => void;
  onSelectEvent: (event: EventItem) => void;
  onUpdateEvent: (event: EventItem, imageFile?: File | null) => Promise<void> | void;
  onDeleteEvent?: (eventId: string) => Promise<void> | void;
  onProfileUpdated?: (updatedUser: UserProfile) => void;
}

export const OrganizerDashboardPage: React.FC<OrganizerDashboardPageProps> = ({
  currentUser,
  events,
  dashboardMetrics,
  isLoading = false,
  onOpenCreateEvent,
  onOpenScanner,
  onSelectEvent,
  onUpdateEvent,
  onDeleteEvent,
  onProfileUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'traffic' | 'calendar' | 'attendees'>('overview');
  const [selectedEventId, setSelectedEventId] = useState<string>(events[0]?.id || '');
  const activeEvent = events.find((e) => e.id === selectedEventId) || events[0];
  const [eventToEdit, setEventToEdit] = useState<EventItem | null>(null);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileForm, setProfileForm] = useState({
    name: currentUser?.name || '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    address: currentUser?.address || '',
    brandName: currentUser?.brandname || currentUser?.organizationName || '',
  });

  useEffect(() => {
    if (!currentUser) return;
    setProfileForm({
      name: currentUser.name || '',
      email: currentUser.email || '',
      phone: currentUser.phone || '',
      address: currentUser.address || '',
      brandName: currentUser.brandname || currentUser.organizationName || '',
    });
  }, [currentUser]);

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
          brandName: profileForm.brandName.trim(),
          isOrganizer: true,
        });
      }
      onProfileUpdated?.({
        ...currentUser,
        name: profileForm.name.trim(),
        email: profileForm.email.trim(),
        phone: profileForm.phone.trim(),
        address: profileForm.address.trim(),
        brandname: profileForm.brandName.trim(),
        organizationName: profileForm.brandName.trim(),
      });
      setIsEditProfileOpen(false);
    } catch (err) {
      setProfileError(
        err instanceof ApiError ? err.message : 'Could not update creator profile.'
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  useEffect(() => {
    if (!events.some((event) => event.id === selectedEventId)) {
      setSelectedEventId(events[0]?.id || '');
    }
  }, [events, selectedEventId]);

  // Merge full creator event details (events) with dashboard telemetry (revenue/tickets)
  // so updated titles, venues, images, tiers, and payout fields never get overwritten by partial dashboard summaries.
  const displayEvents = React.useMemo(() => {
    const dashList = dashboardMetrics?.events || [];
    if (events.length === 0) return dashList;
    const dashById = new Map(dashList.map((d) => [d.id, d]));
    return events.map((ev) => {
      const dash = dashById.get(ev.id);
      if (!dash) return ev;
      return {
        ...ev,
        revenue: dash.revenue !== undefined ? dash.revenue : ev.revenue,
        attendeesCount: Math.max(ev.attendeesCount || 0, dash.attendeesCount || 0),
      };
    });
  }, [events, dashboardMetrics?.events]);
  const grossSalesNGN =
    dashboardMetrics?.totalRevenue ??
    displayEvents.reduce((sum, ev) => sum + (ev.revenue ?? ev.startingPrice * (ev.attendeesCount || 0)), 0);
  const totalPageViews = 0;
  const activeConcurrentLive = displayEvents.length;
  const totalTicketsSold =
    dashboardMetrics?.totalTickets ??
    displayEvents.reduce((sum, ev) => sum + (ev.attendeesCount || 0), 0);
  const totalCapacity = Math.max(
    1,
    displayEvents.reduce((sum, ev) => sum + (ev.maxCapacity || 100), 0)
  );
  const checkinRate = totalTicketsSold > 0 ? Math.min(100, Math.round((totalTicketsSold / totalCapacity) * 100)) : 0;
  const avgOrderValueNGN = totalTicketsSold > 0 ? Math.round(grossSalesNGN / totalTicketsSold) : 0;

  const handleExportAttendees = () => {
    const header = 'EventID,EventTitle,Date,Venue,TicketsIssued,MaxCapacity,GrossRevenueNGN\n';
    const rows = displayEvents
      .map((ev) => {
        const sales = ev.revenue ?? ev.startingPrice * (ev.attendeesCount || 0);
        const safeTitle = `"${(ev.title || '').replace(/"/g, '""')}"`;
        const safeVenue = `"${(ev.location.venue || '').replace(/"/g, '""')}"`;
        return `${ev.id},${safeTitle},${ev.date},${safeVenue},${ev.attendeesCount || 0},${ev.maxCapacity || 0},${sales}`;
      })
      .join('\n');

    const csvContent = 'data:text/csv;charset=utf-8,' + header + rows;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `organizer-report-${activeEvent?.slug || 'echelontix'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="pt-28 pb-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      
      {/* Dashboard Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#E5A93C] tracking-widest mb-1.5">
            <Sparkles className="w-4 h-4" />
            <span>Promoter & Organizer Suite</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black font-serif text-white tracking-tight">
            ORGANIZER <span className="text-gold-metallic">CONSOLE</span>
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
            Real-time sales telemetry, live event traffic analytics, and turnstile gate controls.
          </p>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          {currentUser && (
            <Button
              size="md"
              variant="glass"
              onClick={() => setIsEditProfileOpen(true)}
              leftIcon={<UserCog className="w-4 h-4 text-zinc-300" />}
            >
              Edit Profile
            </Button>
          )}

          <Button
            size="md"
            variant="glass"
            onClick={onOpenScanner}
            leftIcon={<QrCode className="w-4 h-4 text-[#E5A93C]" />}
          >
            Launch Gate Scanner
          </Button>

          <Button
            size="md"
            variant="gold"
            onClick={onOpenCreateEvent}
            leftIcon={<PlusCircle className="w-4 h-4" />}
          >
            Create New Event
          </Button>
        </div>
      </div>

      {/* Direct Settlement Notice Banner */}
      <div className="mb-8 p-3.5 sm:p-4 rounded-2xl bg-linear-to-r from-[#141424] to-[#0D0D14] border border-[#E5A93C]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#E5A93C]/15 border border-[#E5A93C]/30 text-[#E5A93C] flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <span className="font-bold text-white block">
              Direct Settlement Model Active (Zero In-App Custodial Hold)
            </span>
            <span className="text-zinc-400 text-[11px]">
              {activeEvent?.payout?.bank && activeEvent?.payout?.accountNumber ? (
                <>
                  Payouts for <span className="text-white font-semibold">{activeEvent.title}</span> settle to{' '}
                  <span className="font-mono text-[#FDE68A]">
                    {activeEvent.payout.bank} ({activeEvent.payout.accountNumber})
                  </span>{' '}
                  via Paystack.
                </>
              ) : (
                'Configure your settlement bank account when creating or editing an event to receive direct Paystack payouts.'
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1 text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
            <CheckCircle2 className="w-3.5 h-3.5" /> Direct Bank Payouts Active
          </span>
        </div>
      </div>

      {/* 4 Metric Telemetry Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        
        {/* Metric 1: Total Gross Revenue Generated */}
        <div className="p-5 rounded-2xl bg-[#0E0E16] border border-white/10 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-mono mb-2">
            <span>GROSS SALES BALANCE</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <span className="text-2xl sm:text-3xl font-mono font-black text-white block">
            {formatNaira(grossSalesNGN)}
          </span>
          <div className="flex items-center gap-1 text-[11px] text-emerald-400 mt-2 font-mono">
            <span>Across {displayEvents.length} hosted event{displayEvents.length === 1 ? '' : 's'}</span>
          </div>
        </div>

        {/* Metric 2: Hosted Events */}
        <div className="p-5 rounded-2xl bg-[#0E0E16] border border-white/10 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-mono mb-2">
            <span>HOSTED EVENTS</span>
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
          </div>
          <span className="text-2xl sm:text-3xl font-mono font-black text-[#FDE68A] block">
            {activeConcurrentLive} <span className="text-xs text-zinc-400 font-normal">event{activeConcurrentLive === 1 ? '' : 's'}</span>
          </span>
          <div className="flex items-center gap-1 text-[11px] text-zinc-400 mt-2 font-mono">
            <span>Avg. order: {formatNaira(avgOrderValueNGN)}</span>
          </div>
        </div>

        {/* Metric 3: Tickets Sold & Depletion Velocity */}
        <div className="p-5 rounded-2xl bg-[#0E0E16] border border-white/10 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-mono mb-2">
            <span>TICKETS ISSUED</span>
            <Ticket className="w-4 h-4 text-[#E5A93C]" />
          </div>
          <span className="text-2xl sm:text-3xl font-mono font-black text-white block">
            {totalTicketsSold} <span className="text-xs text-zinc-500 font-normal">/ {totalCapacity}</span>
          </span>
          <div className="w-full bg-white/10 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-linear-to-r from-[#E5A93C] to-[#FDE68A] h-full rounded-full" style={{ width: `${checkinRate}%` }} />
          </div>
        </div>

        {/* Metric 4: Capacity Utilization */}
        <div className="p-5 rounded-2xl bg-[#0E0E16] border border-white/10 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-mono mb-2">
            <span>CAPACITY UTILIZATION</span>
            <QrCode className="w-4 h-4 text-indigo-400" />
          </div>
          <span className="text-2xl sm:text-3xl font-mono font-black text-white block">
            {checkinRate}%
          </span>
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 mt-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Gate Scanner Ready</span>
          </div>
        </div>

      </div>

      {/* Organizer Console Navigation Tabs */}
      <div className="flex items-center gap-2 bg-[#12121D] p-1.5 rounded-2xl border border-white/8 mb-8 overflow-x-auto custom-scrollbar">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 ${
            activeTab === 'overview'
              ? 'bg-[#E5A93C] text-black shadow-md'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Sales & Telemetry Overview ({events.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('traffic')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 ${
            activeTab === 'traffic'
              ? 'bg-[#E5A93C] text-black shadow-md'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <Eye className="w-4 h-4" />
          <span>Live Traffic & Audience Analytics</span>
        </button>

        <button
          onClick={() => setActiveTab('calendar')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 ${
            activeTab === 'calendar'
              ? 'bg-[#E5A93C] text-black shadow-md'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Production Calendar & Run of Show</span>
        </button>

        <button
          onClick={() => setActiveTab('attendees')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 ${
            activeTab === 'attendees'
              ? 'bg-[#E5A93C] text-black shadow-md'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Live Gate Check-in Stream</span>
        </button>
      </div>

      {/* Tab: Live Traffic & Audience Analytics */}
      {activeTab === 'traffic' && activeEvent && (
        <LiveTrafficAnalytics event={activeEvent} />
      )}

      {/* Tab: Production Calendar */}
      {activeTab === 'calendar' && (
        <EventCalendarView
          mode="organizer"
          allEvents={events}
          organizerEvents={events}
          onSelectEvent={onSelectEvent}
          onOpenCreateEvent={onOpenCreateEvent}
          onOpenScanner={onOpenScanner}
        />
      )}

      {/* Tab: Overview (Sales Telemetry + Event Manager + Live Transactions) */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Col (8 cols): Event Selector & Ticket Tier Performance */}
        <div className="lg:col-span-8 space-y-6">
          
          <div className="bg-[#0E0E16] rounded-2xl border border-white/10 p-5 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-white/8">
              <div>
                <h3 className="text-base font-bold text-white font-serif">Your Hosted Events ({displayEvents.length})</h3>
                <span className="text-xs text-zinc-400 font-mono">Select an event to inspect sales & traffic</span>
              </div>
              <button
                onClick={() => setActiveTab('traffic')}
                className="text-xs font-mono text-[#E5A93C] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View Traffic Telemetry</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {isLoading ? (
              <div className="mt-4 rounded-xl border border-white/8 bg-[#11111A] p-8 text-center text-xs text-zinc-400 font-mono">
                Loading your hosted events...
              </div>
            ) : displayEvents.length === 0 ? (
              <div className="mt-4 rounded-xl border border-white/8 bg-[#11111A] p-6 text-center">
                <p className="text-sm font-semibold text-white">No events created with this organizer account yet.</p>
                <p className="mt-1 text-xs text-zinc-400">Create an event to manage and edit its details here.</p>
                <Button
                  size="sm"
                  variant="gold"
                  onClick={onOpenCreateEvent}
                  leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
                  className="mt-4"
                >
                  Create New Event
                </Button>
              </div>
            ) : (
            <div className="space-y-3 mt-4">
              {displayEvents.map((ev) => {
                const isSelected = ev.id === activeEvent?.id;
                const eventSales = ev.revenue ?? ev.startingPrice * (ev.attendeesCount || 0);
                return (
                  <div
                    key={ev.id}
                    onClick={() => setSelectedEventId(ev.id)}
                    className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-[#161624] border-[#E5A93C] shadow-md shadow-[#E5A93C]/10 ring-1 ring-[#E5A93C]'
                        : 'bg-[#11111A] border-white/8 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={ev.image}
                        alt={ev.title}
                        className="w-14 h-14 rounded-lg object-cover shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-white line-clamp-1">{ev.title}</h4>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold">
                            Active
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400">
                          {formatDate(ev.date)} • 📍 {ev.location.venue}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <span className="text-[10px] text-zinc-500 font-mono uppercase block">Sales Gross</span>
                        <span className="text-sm font-mono font-bold text-[#FDE68A]">
                          {formatNaira(eventSales)}
                        </span>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEventToEdit(ev);
                        }}
                        className="p-2 rounded-lg bg-white/5 hover:bg-[#E5A93C]/15 text-zinc-300 hover:text-[#FDE68A] cursor-pointer"
                        title="Edit Event Details"
                        aria-label={`Edit ${ev.title}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {onDeleteEvent && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm(`Are you sure you want to delete "${ev.title}"? This action cannot be undone.`)) {
                              void onDeleteEvent(ev.id);
                            }
                          }}
                          className="p-2 rounded-lg bg-white/5 hover:bg-rose-500/20 text-zinc-300 hover:text-rose-400 cursor-pointer"
                          title="Delete Event"
                          aria-label={`Delete ${ev.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(ev);
                        }}
                        className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer"
                        title="View Public Page"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>

          {/* Ticket Tier Breakdown for Active Event */}
          {activeEvent && (
            <div className="bg-[#0E0E16] rounded-2xl border border-white/10 p-5 shadow-xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-white font-serif">
                  Ticket Tier Performance: {activeEvent.title}
                </h3>
                <span className="text-[11px] font-mono text-[#FDE68A]">
                  Avg. Order: {formatNaira(avgOrderValueNGN)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {activeEvent.ticketTiers.map((tier) => (
                  <div key={tier.id} className="p-4 rounded-xl bg-[#12121D] border border-white/8">
                    <span className="text-xs font-bold text-white block mb-1">{tier.name}</span>
                    <span className="text-base font-mono font-extrabold text-[#FDE68A] block">
                      {formatNaira(tier.price)}
                    </span>
                    <p className="text-[11px] text-zinc-400 mt-2 font-mono">
                      {tier.total - tier.available} sold / {tier.total} total
                    </p>
                    <div className="w-full bg-white/10 h-1.5 rounded-full mt-1.5 overflow-hidden">
                      <div
                        className="bg-[#E5A93C] h-full rounded-full"
                        style={{ width: `${Math.round(((tier.total - tier.available) / tier.total) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Right Col (4 cols): Event Revenue Breakdown & Gate Verification */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Per-Event Revenue Summary */}
          <div className="bg-[#0E0E16] rounded-2xl border border-white/10 p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/8 mb-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <h3 className="text-sm font-bold text-white font-serif">Event Sales Summary</h3>
              </div>
            </div>

            {displayEvents.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center">
                Publish an event to track real-time ticket sales here.
              </p>
            ) : (
              <div className="space-y-2.5">
                {displayEvents.map((ev) => {
                  const sales = ev.revenue ?? ev.startingPrice * (ev.attendeesCount || 0);
                  return (
                    <div key={ev.id} className="p-2.5 rounded-xl bg-white/5 border border-white/5 flex items-center justify-between text-xs gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-white block truncate">{ev.title}</span>
                        <span className="text-[10px] text-zinc-400 font-mono">
                          {ev.attendeesCount || 0} tickets • {formatDate(ev.date)}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xs font-mono font-bold text-[#FDE68A] block">
                          {formatNaira(sales)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Gate Verification Launch Card */}
          <div className="bg-[#0E0E16] rounded-2xl border border-white/10 p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/8 mb-3">
              <div>
                <h3 className="text-sm font-bold text-white font-serif">Gate Check-In Control</h3>
                <span className="text-[11px] text-zinc-400 font-mono">Verify attendee tokens live</span>
              </div>

              <Button
                size="sm"
                variant="glass"
                onClick={handleExportAttendees}
                leftIcon={<Download className="w-3.5 h-3.5" />}
                className="text-xs"
              >
                CSV
              </Button>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed mb-4">
              Scan or enter attendee ticket codes at the door to validate entry in real time.
            </p>

            <Button
              size="sm"
              variant="outline"
              onClick={onOpenScanner}
              leftIcon={<QrCode className="w-3.5 h-3.5" />}
              className="w-full text-xs"
            >
              Launch Live Gate Scanner
            </Button>
          </div>

        </div>

      </div>
      )}

      {/* Tab: Event Sales & Capacity Report */}
      {activeTab === 'attendees' && (
        <div className="bg-[#0E0E16] rounded-3xl border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/8">
            <div>
              <h3 className="text-lg font-bold text-white font-serif">Hosted Events & Attendance Report</h3>
              <p className="text-xs text-zinc-400">Live figures synchronized from your creator dashboard.</p>
            </div>

            <div className="flex items-center gap-2.5">
              <Button
                size="sm"
                variant="glass"
                onClick={handleExportAttendees}
                leftIcon={<Download className="w-3.5 h-3.5" />}
              >
                Export CSV Report
              </Button>
              <Button
                size="sm"
                variant="gold"
                onClick={onOpenScanner}
                leftIcon={<QrCode className="w-3.5 h-3.5" />}
              >
                Launch Gate Scanner
              </Button>
            </div>
          </div>

          {displayEvents.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              No hosted events found yet. Create an event to inspect attendance and revenue.
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/8 text-zinc-400 font-mono text-[11px] uppercase">
                    <th className="pb-3 pr-4">Event ID</th>
                    <th className="pb-3 px-4">Event Title</th>
                    <th className="pb-3 px-4">Date</th>
                    <th className="pb-3 px-4">Tickets Issued</th>
                    <th className="pb-3 px-4">Gross Revenue</th>
                    <th className="pb-3 pl-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {displayEvents.map((ev) => {
                    const sales = ev.revenue ?? ev.startingPrice * (ev.attendeesCount || 0);
                    return (
                      <tr key={ev.id} className="hover:bg-white/5 transition-colors">
                        <td className="py-3 pr-4 font-mono font-bold text-[#FDE68A]">#{ev.id}</td>
                        <td className="py-3 px-4 font-bold text-white">{ev.title}</td>
                        <td className="py-3 px-4 text-zinc-300 font-mono">{formatDate(ev.date)}</td>
                        <td className="py-3 px-4 font-mono text-zinc-300">
                          {ev.attendeesCount || 0} / {ev.maxCapacity || 0}
                        </td>
                        <td className="py-3 px-4 font-mono text-zinc-300">
                          {formatNaira(sales)}
                        </td>
                        <td className="py-3 pl-4 text-right">
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3" /> Active
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <EditEventModal
        event={eventToEdit}
        isOpen={Boolean(eventToEdit)}
        onClose={() => setEventToEdit(null)}
        onSave={async (updatedEvent, imageFile) => {
          await onUpdateEvent(updatedEvent, imageFile);
          setEventToEdit(null);
        }}
      />

      <Modal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        title="Update Organizer Profile"
        subtitle="Keep your creator brand and contact details up to date."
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
            label="Brand / Organization Name"
            value={profileForm.brandName}
            onChange={(e) => setProfileForm((p) => ({ ...p, brandName: e.target.value }))}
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
