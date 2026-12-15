import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { 
  Calendar, 
  Clock, 
  MapPin, 
  Star, 
  ShieldCheck, 
  Users, 
  Heart, 
  Share2, 
  Ticket, 
  Sparkles, 
  ChevronRight, 
  ArrowLeft,
  Check,
  Building2,
  Lock,
  Plus,
  Minus,
  Download,
  CreditCard,
  Zap,
  CheckCircle2,
  Navigation,
  ExternalLink,
  Smartphone,
  QrCode,
  User,
  Mail,
  Phone
} from 'lucide-react';
import { EventItem, TicketTier, PurchasedTicket, UserProfile } from '../types';
import { formatNaira, formatDate, getTimeRemaining, isEventPast } from '../utils/formatters';
import { ApiError, attendEvent, getEventById, getTicketPurchaseCount, isApiConfigured } from '../services/api';
import { copyTextToClipboard, getEventShareUrl } from '../utils/eventLinks';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EventLocationMap } from '../components/map/EventLocationMap';
import { EventCard } from '../components/cards/EventCard';
import { DigitalTicketPass } from '../components/shared/DigitalTicketPass';
import { downloadTicketPassPdf } from '../utils/ticketPassExport';

export interface EventDetailsPageProps {
  event: EventItem | null;
  initialTierId?: string;
  isLoading?: boolean;
  currentUser?: UserProfile | null;
  isSaved: boolean;
  onToggleSave: (eventId: string) => void;
  onTicketPurchased: (tickets: PurchasedTicket | PurchasedTicket[]) => void;
  onViewMyTickets: () => void;
  onSelectRelatedEvent: (event: EventItem) => void;
  onLinkCopied?: () => void;
  onBack: () => void;
  allEvents: EventItem[];
}

export const EventDetailsPage: React.FC<EventDetailsPageProps> = ({
  event,
  initialTierId,
  isLoading = false,
  currentUser,
  isSaved,
  onToggleSave,
  onTicketPurchased,
  onViewMyTickets,
  onSelectRelatedEvent,
  onLinkCopied,
  onBack,
  allEvents,
}) => {
  const [liveEvent, setLiveEvent] = useState<EventItem | null>(event);
  const [selectedImage, setSelectedImage] = useState(event?.image || '');
  const [selectedTier, setSelectedTier] = useState<TicketTier | null>(() => {
    if (!event) return null;
    if (initialTierId) {
      const found = event.ticketTiers.find((t) => t.id === initialTierId);
      if (found) return found;
    }
    return event.ticketTiers[0] || null;
  });

  const [quantity, setQuantity] = useState(1);
  const [checkoutStep, setCheckoutStep] = useState<'tier' | 'form' | 'success'>('tier');
  const [isProcessing, setIsProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [issuedTicket, setIssuedTicket] = useState<PurchasedTicket | null>(null);
  const [issuedTicketsCount, setIssuedTicketsCount] = useState(1);
  const [isDownloadingPass, setIsDownloadingPass] = useState(false);

  const [formData, setFormData] = useState({
    fullName: currentUser?.name || '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    campusMatric: '',
  });

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPassId, setCopiedPassId] = useState(false);
  const [countdown, setCountdown] = useState(() =>
    getTimeRemaining(event?.date || new Date().toISOString())
  );

  // Load Paystack inline script
  useEffect(() => {
    const existing = document.querySelector('script[src="https://js.paystack.co/v1/inline.js"]');
    if (existing) return;
    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v1/inline.js';
    script.async = true;
    document.body.appendChild(script);
    return () => {
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
    };
  }, []);

  // Sync event changes & hydrate fresh tiers/tables from backend
  useEffect(() => {
    if (!event) {
      setLiveEvent(null);
      setSelectedTier(null);
      return;
    }

    let active = true;
    setLiveEvent(event);
    setSelectedImage(event.image);
    if (initialTierId) {
      const found = event.ticketTiers.find((t) => t.id === initialTierId);
      if (found) setSelectedTier(found);
      else setSelectedTier(event.ticketTiers[0] || null);
    } else {
      setSelectedTier(event.ticketTiers[0] || null);
    }
    setCheckoutStep('tier');
    setCheckoutError(null);
    setIssuedTicket(null);

    if (isApiConfigured()) {
      getEventById(event.id)
        .then((fresh) => {
          if (!active) return;
          setLiveEvent(fresh);
          setSelectedImage(fresh.image);
          const matched = initialTierId
            ? fresh.ticketTiers.find((t) => t.id === initialTierId)
            : undefined;
          setSelectedTier(matched || fresh.ticketTiers[0] || null);
        })
        .catch(() => {
          // Keep passed event data if single-event lookup fails
        });
    }

    return () => {
      active = false;
    };
  }, [event, initialTierId]);

  // Sync user info if logged in
  useEffect(() => {
    if (currentUser) {
      setFormData((prev) => ({
        ...prev,
        fullName: prev.fullName || currentUser.name,
        email: prev.email || currentUser.email,
        phone: prev.phone || currentUser.phone || '',
      }));
    }
  }, [currentUser]);

  // Countdown loop
  useEffect(() => {
    const targetDate = liveEvent?.date || event?.date;
    if (!targetDate) return;
    setCountdown(getTimeRemaining(targetDate));
    const timer = setInterval(() => {
      setCountdown(getTimeRemaining(targetDate));
    }, 1000);
    return () => clearInterval(timer);
  }, [liveEvent?.date, event?.date]);

  if (isLoading && !event) {
    return (
      <div className="pt-32 pb-24 text-center px-4">
        <div className="w-8 h-8 border-2 border-[#E5A93C] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-mono uppercase tracking-widest text-zinc-400">Loading event details...</p>
      </div>
    );
  }

  if (!event || !liveEvent || !selectedTier) {
    return (
      <div className="pt-32 pb-24 text-center px-4">
        <h2 className="text-xl font-bold text-white">Event not found</h2>
        <Button size="md" variant="gold" onClick={onBack} className="mt-4">
          Back to Explore
        </Button>
      </div>
    );
  }

  const eventIsPast = isEventPast(liveEvent.date);

  const relatedEvents = allEvents
    .filter((e) => e.id !== event.id && !isEventPast(e.date) && (e.category === event.category || e.location.city === event.location.city))
    .slice(0, 3);

  const handleShare = async () => {
    const shareUrl = getEventShareUrl(liveEvent);
    const copied = await copyTextToClipboard(shareUrl);
    if (copied) {
      setCopiedLink(true);
      onLinkCopied?.();
      setTimeout(() => setCopiedLink(false), 2000);
    }

    const isMobilePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;

    if (isMobilePointer && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: liveEvent.title,
          text: liveEvent.tagline,
          url: shareUrl,
        });
      } catch {
        // Ignore user cancel or share sheet dismissal
      }
    }
  };

  const subtotal = selectedTier.price * quantity;
  const serviceFee = 0; // 0% promotional fee
  const total = subtotal + serviceFee;

  const formattedStartingPrice = formatNaira(event.startingPrice);
  const formattedTotal = formatNaira(total);

  const handleQuickAutofill = () => {
    if (!currentUser) return;
    setFormData((prev) => ({
      ...prev,
      fullName: currentUser.name || prev.fullName,
      email: currentUser.email || prev.email,
      phone: currentUser.phone || prev.phone,
    }));
  };

  const finalizeAttendEvent = async () => {
    setIsProcessing(true);
    setCheckoutError(null);

    const buyerName = formData.fullName.trim() || 'Guest Passholder';
    const buyerEmail = formData.email.trim() || 'guest@echelontix.com';
    const buyerPhone = formData.phone.trim() || '+234 800 000 0000';
    const ticketType =
      selectedTier.backendType || selectedTier.name.toLowerCase().replace(/\s+/g, '_');
    const orderId = `ORD-${Date.now()}`;
    const purchaseDate = new Date().toISOString();

    try {
      const createdTickets: PurchasedTicket[] = [];

      for (let i = 0; i < quantity; i++) {
        let issuedToken = `ECH-${Math.floor(100000 + Math.random() * 900000)}`;
        if (isApiConfigured()) {
          const res = await attendEvent({
            event_id: liveEvent.id,
            email: buyerEmail,
            ticket_type: ticketType,
          });
          issuedToken = res.token;
        }

        createdTickets.push({
          ticketId: issuedToken,
          orderId,
          eventId: liveEvent.id,
          eventTitle: liveEvent.title,
          eventImage: liveEvent.image,
          eventDate: liveEvent.date,
          eventTime: liveEvent.time,
          venue: liveEvent.location.venue,
          city: liveEvent.location.city,
          tierName: selectedTier.name,
          pricePaid: selectedTier.price,
          quantity: 1,
          holderName: buyerName,
          holderEmail: buyerEmail,
          holderPhone: buyerPhone,
          qrCodeValue: issuedToken,
          purchaseDate,
          status: 'valid',
        });
      }

      setIssuedTicket(createdTickets[0]);
      setIssuedTicketsCount(createdTickets.length);
      setCheckoutStep('success');

      setLiveEvent((prev) => {
        if (!prev) return prev;
        const nextCount = getTicketPurchaseCount(prev) + createdTickets.length;
        return {
          ...prev,
          attendeesCount: nextCount,
          purchaseCount: nextCount,
          ticketsSold: nextCount,
          ticketTiers: prev.ticketTiers.map((tier) =>
            tier.id === selectedTier.id
              ? { ...tier, available: Math.max(0, (tier.available || 0) - createdTickets.length) }
              : tier
          ),
        };
      });

      if (isApiConfigured()) {
        getEventById(liveEvent.id, true)
          .then((fresh) => setLiveEvent(fresh))
          .catch(() => {});
      }

      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#E5A93C', '#FDE68A', '#FFFFFF', '#10B981'],
        });
      } catch {
        // ignore if not supported
      }

      onTicketPurchased(createdTickets);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Failed to generate ticket. Please contact support or try again.';
      setCheckoutError(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCompletePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (eventIsPast) {
      setCheckoutError('Registration is closed. Tickets cannot be acquired for a past event.');
      return;
    }

    const buyerEmail = formData.email.trim();
    if (!buyerEmail) {
      setCheckoutError('Please enter your email address for pass delivery.');
      return;
    }

    if (total > 0 && isApiConfigured()) {
      const paystackKey = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;
      const PaystackPop = (window as unknown as { PaystackPop?: any }).PaystackPop;

      if (!paystackKey) {
        setCheckoutError('Payment service is temporarily unavailable. Please try again later.');
        return;
      }

      if (!PaystackPop) {
        setCheckoutError('Payment service failed to load. Please refresh the page and try again.');
        return;
      }

      const handler = PaystackPop.setup({
        key: paystackKey,
        email: buyerEmail,
        amount: Math.round(total * 100),
        ref: String(Date.now()),
        onClose: () => {},
        callback: () => {
          void finalizeAttendEvent();
        },
      });
      handler.openIframe();
      return;
    }

    void finalizeAttendEvent();
  };

  const handleDownloadPass = async () => {
    if (!issuedTicket || isDownloadingPass) return;
    setIsDownloadingPass(true);
    try {
      const tierPrices = liveEvent?.ticketTiers?.map((t) => t.price);
      await downloadTicketPassPdf(issuedTicket, tierPrices);
    } catch (err) {
      console.error('Failed to export ticket PDF:', err);
      setCheckoutError('Could not generate ticket PDF. Please try again.');
    } finally {
      setIsDownloadingPass(false);
    }
  };

  return (
    <div className="pt-20 sm:pt-24 pb-28 sm:pb-24 max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 overflow-x-clip">
      
      {/* Top Header Strip with Navigation & Actions */}
      <div className="flex items-center justify-between gap-2 py-3 sm:py-4 mb-3 sm:mb-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-mono font-bold text-zinc-400 hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-[#E5A93C]" />
          <span>BACK TO EXPLORE</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleShare}
            className="px-2.5 py-2 sm:p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition-colors cursor-pointer flex items-center gap-1.5 text-xs"
          >
            {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
            <span>{copiedLink ? 'Link Copied' : 'Share'}</span>
          </button>

          <button
            onClick={() => onToggleSave(event.id)}
            className={`px-2.5 py-2 sm:p-2.5 rounded-xl border transition-colors cursor-pointer flex items-center gap-1.5 text-xs ${
              isSaved
                ? 'bg-[#E5A93C] text-black border-[#E5A93C] font-bold'
                : 'bg-white/5 hover:bg-white/10 text-white border-white/10'
            }`}
          >
            <Heart className={`w-4 h-4 ${isSaved ? 'fill-black' : ''}`} />
            <span>{isSaved ? 'Saved' : 'Save'}</span>
          </button>
        </div>
      </div>

      {/* Hero Banner Container */}
      <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden border border-white/12 shadow-2xl min-h-[320px] sm:min-h-[440px] mb-5 sm:mb-8 flex flex-col justify-end">
        <img
          src={selectedImage}
          alt={event.title}
          className="absolute inset-0 w-full h-full object-cover brightness-90"
        />
        <div className="absolute inset-0 bg-linear-to-t from-[#070709] via-[#070709]/60 to-transparent" />

        <div className="relative z-10 p-4 sm:p-8 lg:p-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-3xl min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-2.5 sm:mb-3">
              <Badge variant="gold" size="sm">{event.category}</Badge>
              {event.isVIPExclusive && <Badge variant="vip" size="sm">VIP Exclusive</Badge>}
              {event.isDettyDecember && <Badge variant="neon" size="sm">Detty December</Badge>}
              {event.ageRestriction && <Badge variant="dark" size="sm">{event.ageRestriction}</Badge>}
            </div>

            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black font-serif text-white tracking-tight leading-tight drop-shadow-lg break-words">
              {event.title}
            </h1>
            <p className="text-zinc-300 text-xs sm:text-base mt-1.5 sm:mt-2 line-clamp-2 sm:line-clamp-none">{event.tagline}</p>
          </div>

          <div className="bg-[#0A0A10]/95 backdrop-blur-md border border-[#E5A93C]/40 px-4 py-2.5 sm:px-5 sm:py-3 rounded-2xl flex items-center justify-between sm:block sm:text-right shrink-0 gap-3">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-mono block">From</span>
              <span className="text-xl sm:text-3xl font-black text-[#FDE68A] font-mono">{formattedStartingPrice}</span>
            </div>
            {!eventIsPast && (
              <button
                type="button"
                onClick={() => document.getElementById('ticket-checkout-section')?.scrollIntoView({ behavior: 'smooth' })}
                className="lg:hidden px-3.5 py-2 rounded-xl bg-linear-to-r from-[#E5A93C] to-[#C27803] text-black font-bold text-xs shadow-md shadow-[#E5A93C]/20 whitespace-nowrap cursor-pointer"
              >
                Get Tickets
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Countdown Timer Strip */}
      <div className="bg-[#0E0E18] border border-white/10 rounded-2xl p-3.5 sm:p-5 mb-6 sm:mb-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 sm:gap-4 shadow-xl">
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#E5A93C]">
          <Clock className="w-4 h-4 shrink-0" />
          <span>{eventIsPast ? 'Event Past' : 'EVENT COUNTDOWN:'}</span>
        </div>

        {eventIsPast ? (
          <div className="text-sm font-bold text-rose-300">Ticket sales are closed for this event.</div>
        ) : (
          <div className="grid grid-cols-4 gap-2 w-full sm:w-auto sm:flex sm:items-center sm:gap-2.5 text-xs sm:text-sm font-mono font-bold text-white">
            <div className="flex flex-col sm:flex-row sm:items-baseline items-center justify-center sm:gap-1 bg-black/40 px-2 py-2 sm:px-3 sm:py-1.5 rounded-xl border border-white/10 min-w-0">
              <span className="text-[#FDE68A] text-base sm:text-lg leading-none">{countdown.days}</span>
              <span className="text-[9px] sm:text-[10px] text-zinc-400 mt-1 sm:mt-0">DAYS</span>
            </div>
            <span className="hidden sm:inline">:</span>
            <div className="flex flex-col sm:flex-row sm:items-baseline items-center justify-center sm:gap-1 bg-black/40 px-2 py-2 sm:px-3 sm:py-1.5 rounded-xl border border-white/10 min-w-0">
              <span className="text-[#FDE68A] text-base sm:text-lg leading-none">{countdown.hours.toString().padStart(2, '0')}</span>
              <span className="text-[9px] sm:text-[10px] text-zinc-400 mt-1 sm:mt-0">HRS</span>
            </div>
            <span className="hidden sm:inline">:</span>
            <div className="flex flex-col sm:flex-row sm:items-baseline items-center justify-center sm:gap-1 bg-black/40 px-2 py-2 sm:px-3 sm:py-1.5 rounded-xl border border-white/10 min-w-0">
              <span className="text-[#FDE68A] text-base sm:text-lg leading-none">{countdown.minutes.toString().padStart(2, '0')}</span>
              <span className="text-[9px] sm:text-[10px] text-zinc-400 mt-1 sm:mt-0">MINS</span>
            </div>
            <span className="hidden sm:inline">:</span>
            <div className="flex flex-col sm:flex-row sm:items-baseline items-center justify-center sm:gap-1 bg-black/40 px-2 py-2 sm:px-3 sm:py-1.5 rounded-xl border border-white/10 min-w-0">
              <span className="text-[#FDE68A] text-base sm:text-lg leading-none">{countdown.seconds.toString().padStart(2, '0')}</span>
              <span className="text-[9px] sm:text-[10px] text-zinc-400 mt-1 sm:mt-0">SECS</span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5 text-xs text-zinc-400">
          <Users className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            {(() => {
              const count = getTicketPurchaseCount(liveEvent);
              if (count === 0) return 'Be the first to grab a ticket';
              return `${count.toLocaleString()} ${count === 1 ? 'ticket' : 'tickets'} sold`;
            })()}
          </span>
        </div>
      </div>

      {/* Main Grid: Left Event Details + Right On-Page Ticket Pass Checkout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
        
        {/* Left Column (7 cols): Details, Map, Gallery, Host */}
        <div className="lg:col-span-7 space-y-6 sm:space-y-8 min-w-0">
          
          {/* Quick Date / Venue cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-[#0E0E16] border border-white/8 flex items-start gap-3 min-w-0">
              <Calendar className="w-5 h-5 text-[#E5A93C] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-mono text-zinc-500 block">Date & Time</span>
                <p className="text-sm font-bold text-white break-words">{formatDate(event.date)}</p>
                <p className="text-xs text-zinc-400 break-words">{event.time} (Doors: {event.doorsOpen || '08:00 PM'})</p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#0E0E16] border border-white/8 flex items-start gap-3 min-w-0">
              <MapPin className="w-5 h-5 text-[#E5A93C] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-mono text-zinc-500 block">Venue & Location</span>
                <p className="text-sm font-bold text-white break-words">{event.location.venue}</p>
                <p className="text-xs text-zinc-400 break-words">{event.location.address}</p>
              </div>
            </div>
          </div>

          {/* Description & Dress Code */}
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-white font-serif mb-3">About This Experience</h3>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed whitespace-pre-line break-words">
              {event.description}
            </p>
            {event.dressCode && (
              <div className="mt-4 p-3.5 rounded-xl bg-white/5 border border-white/8 flex flex-wrap items-center gap-2 text-xs text-zinc-300">
                <span className="font-bold text-[#FDE68A]">Dress Code:</span>
                <span>{event.dressCode}</span>
              </div>
            )}
          </div>

          {/* Venue Google Maps & Turn-by-Turn GPS Directions */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-lg sm:text-xl font-bold text-white font-serif flex items-center gap-2">
                <span>Venue & Location Navigation</span>
              </h3>
              <span className="text-[10px] font-mono uppercase text-[#E5A93C] tracking-widest">
                ● Live Google Maps
              </span>
            </div>
            <EventLocationMap event={event} height="320px" />
          </div>

          {/* Photo Atmosphere Gallery */}
          {event.galleryImages && event.galleryImages.length > 0 && (
            <div>
              <h3 className="text-base font-bold text-white font-serif mb-3">Event Atmosphere</h3>
              <div className="flex gap-3 overflow-x-auto pb-2 custom-scrollbar">
                <img
                  src={event.image}
                  alt="Main"
                  onClick={() => setSelectedImage(event.image)}
                  className={`w-28 h-20 rounded-xl object-cover cursor-pointer border-2 transition-all shrink-0 ${
                    selectedImage === event.image ? 'border-[#E5A93C]' : 'border-transparent opacity-60 hover:opacity-100'
                  }`}
                />
                {event.galleryImages.map((img, idx) => (
                  <img
                    key={idx}
                    src={img}
                    alt={`Gallery ${idx}`}
                    onClick={() => setSelectedImage(img)}
                    className={`w-28 h-20 rounded-xl object-cover cursor-pointer border-2 transition-all shrink-0 ${
                      selectedImage === img ? 'border-[#E5A93C]' : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Host Profile */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#0E0E16] border border-white/8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={event.organizer.avatar}
                alt={event.organizer.name}
                className="w-11 h-11 sm:w-14 sm:h-14 rounded-full object-cover border-2 border-[#E5A93C]/50 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-sm sm:text-base font-bold text-white truncate">{event.organizer.name}</h4>
                  {event.organizer.verified && (
                    <ShieldCheck className="w-4 h-4 text-[#E5A93C] shrink-0" aria-label="Verified Organizer" />
                  )}
                </div>
                <p className="text-xs text-zinc-400 truncate">
                  {event.organizer.eventsHosted} Events Hosted • {event.organizer.followersCount.toLocaleString()} Followers
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 bg-black/40 px-2.5 sm:px-3 py-1.5 rounded-xl border border-white/10 text-xs font-mono text-[#FDE68A] shrink-0">
              <Star className="w-4 h-4 fill-[#E5A93C] text-[#E5A93C]" />
              <span className="font-bold">{event.organizer.rating}</span>
            </div>
          </div>

        </div>

        {/* Right Column (5 cols): Integrated On-Page Ticket Checkout System */}
        <div className="lg:col-span-5 min-w-0" id="ticket-checkout-section">
          {eventIsPast ? (
            <div className="lg:sticky lg:top-28 rounded-2xl sm:rounded-3xl border border-rose-400/30 bg-[#0E0E18] p-5 sm:p-6 text-center shadow-2xl">
              <h2 className="text-lg font-bold text-rose-300">Event Past</h2>
              <p className="mt-2 text-sm text-zinc-400">Ticket sales are closed because this event date has passed.</p>
            </div>
          ) : (
          <div className="lg:sticky lg:top-28 p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-[#0E0E18] border border-white/12 shadow-2xl space-y-5">
            
            {/* STEP 1: Select Ticket Tier & Quantity */}
            {checkoutStep === 'tier' && (
              <>
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/8">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white font-serif">Select Access Pass</h3>
                    <p className="text-[11px] text-zinc-400">Instant encrypted dynamic QR pass delivery</p>
                  </div>
                  <Badge variant="gold" size="sm" className="shrink-0">0% Fee</Badge>
                </div>

                <div className="space-y-3">
                  {liveEvent.ticketTiers.map((tier) => {
                    const isSelected = selectedTier.id === tier.id;
                    const priceStr = formatNaira(tier.price);
                    return (
                      <div
                        key={tier.id}
                        onClick={() => setSelectedTier(tier)}
                        className={`p-3.5 sm:p-4 rounded-2xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-[#181828] border-[#E5A93C] shadow-lg shadow-[#E5A93C]/15 ring-1 ring-[#E5A93C]'
                            : 'bg-[#12121A] border-white/8 hover:border-white/20'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-bold text-white break-words">{tier.name}</span>
                            {tier.isPopular && <Badge variant="gold" size="sm">Popular</Badge>}
                          </div>
                          <span className="text-base font-mono font-extrabold text-[#FDE68A] shrink-0">{priceStr}</span>
                        </div>

                        <p className="text-xs text-zinc-400 leading-relaxed mb-2.5">{tier.description}</p>

                        <ul className="space-y-1 text-[11px] text-zinc-300">
                          {tier.perks.map((perk, pIdx) => (
                            <li key={pIdx} className="flex items-center gap-1.5">
                              <Sparkles className="w-3 h-3 text-[#E5A93C] shrink-0" />
                              <span>{perk}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>

                {/* Quantity Controls */}
                <div className="p-3.5 rounded-2xl bg-[#12121D] border border-white/8 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white block">Pass Quantity</span>
                    <span className="text-[10px] text-zinc-400">Max 10 passes per checkout</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={quantity <= 1}
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-white transition-colors cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono text-base font-bold text-white w-6 text-center">{quantity}</span>
                    <button
                      type="button"
                      disabled={quantity >= 10}
                      onClick={() => setQuantity(Math.min(10, quantity + 1))}
                      className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-white transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Summary & Proceed CTA */}
                <div className="pt-3 border-t border-white/8 space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-zinc-400">Total Due ({quantity} pass{quantity > 1 ? 'es' : ''})</span>
                    <span className="text-xl font-mono font-black text-[#FDE68A]">{formattedTotal}</span>
                  </div>

                  <Button
                    id="page-proceed-to-checkout-btn"
                    size="lg"
                    variant="gold"
                    onClick={() => setCheckoutStep('form')}
                    rightIcon={<ChevronRight className="w-5 h-5" />}
                    className="w-full text-base font-bold shadow-xl shadow-[#E5A93C]/25 cursor-pointer"
                  >
                    Proceed with {selectedTier.name}
                  </Button>
                  <div className="text-center text-[10px] text-zinc-500 font-mono">
                    🔒 Instant delivery to SMS, WhatsApp & Apple Wallet • 0% Fees
                  </div>
                </div>
              </>
            )}

            {/* STEP 2: On-Page Attendee Registration & Payment Gateway */}
            {checkoutStep === 'form' && (
              <form onSubmit={handleCompletePurchase} className="space-y-4">
                
                {/* Header with back to tier selection */}
                <div className="flex items-center justify-between pb-3 border-b border-white/8">
                  <button
                    type="button"
                    onClick={() => setCheckoutStep('tier')}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer font-mono"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-[#E5A93C]" />
                    <span>Change Tier</span>
                  </button>
                  {currentUser && (
                    <button
                      type="button"
                      onClick={handleQuickAutofill}
                      className="text-[11px] font-mono text-[#E5A93C] hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Zap className="w-3 h-3" />
                      <span>Fill from Profile</span>
                    </button>
                  )}
                </div>

                {/* Selected Tier Pill */}
                <div className="p-3 rounded-xl bg-[#141424] border border-[#E5A93C]/30 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white block">{selectedTier.name} × {quantity}</span>
                    <span className="text-[10px] text-zinc-400">{event.location.venue}</span>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#FDE68A]">{formattedTotal}</span>
                </div>

                {/* Attendee Form Fields */}
                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                      Full Legal Name (For Gate ID Verification)
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        placeholder="e.g. John Doe"
                        value={formData.fullName}
                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/50 border border-white/15 text-white text-base sm:text-xs placeholder:text-zinc-600 focus:outline-none focus:border-[#E5A93C]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                      Email Address (Instant QR Pass Delivery)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        placeholder="e.g. yourname@gmail.com"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/50 border border-white/15 text-white text-base sm:text-xs placeholder:text-zinc-600 focus:outline-none focus:border-[#E5A93C]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                      Phone Number / WhatsApp (SMS Pass)
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        placeholder="+234 814 000 0000"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/50 border border-white/15 text-white text-base sm:text-xs placeholder:text-zinc-600 focus:outline-none focus:border-[#E5A93C]"
                      />
                    </div>
                  </div>

                  {event.location.isCampus && (
                    <div>
                      <label className="text-[11px] font-mono uppercase text-[#FDE68A] block mb-1">
                        Campus Matriculation / Student ID No.
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. UNILAG/2023/SCI/0492"
                        value={formData.campusMatric}
                        onChange={(e) => setFormData({ ...formData, campusMatric: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-xl bg-black/50 border border-[#E5A93C]/40 text-white text-base sm:text-xs placeholder:text-zinc-600 focus:outline-none focus:border-[#E5A93C]"
                      />
                    </div>
                  )}
                </div>

                {/* Payment Gateway */}
                <div>
                  <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1.5">
                    Payment Gateway
                  </label>
                  <div className="p-3 rounded-xl border bg-[#E5A93C]/15 border-[#E5A93C] text-white shadow-sm flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold block text-white">Paystack Checkout</span>
                      <span className="text-[10px] text-zinc-300 block">
                        Cards (Visa/Mastercard/Verve), Bank Transfer, USSD & Apple Pay
                      </span>
                    </div>
                    <Badge variant="gold" size="sm">Active</Badge>
                  </div>
                </div>

                {/* Final Submit CTA */}
                <div className="pt-3 border-t border-white/8 space-y-2">
                  {checkoutError && (
                    <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
                      {checkoutError}
                    </div>
                  )}
                  <Button
                    type="submit"
                    id="page-complete-payment-btn"
                    size="lg"
                    variant="gold"
                    isLoading={isProcessing}
                    leftIcon={<Lock className="w-4 h-4" />}
                    className="w-full text-sm font-bold shadow-xl shadow-[#E5A93C]/25 cursor-pointer"
                  >
                    {isProcessing ? 'Processing Secure Pass...' : `Pay ${formattedTotal} & Generate Pass`}
                  </Button>
                  <div className="flex items-center justify-center gap-1.5 text-[10px] text-zinc-400 font-mono">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>256-bit SSL • 100% Anti-Fraud Guarantee</span>
                  </div>
                </div>

              </form>
            )}

            {/* STEP 3: Pass Issued Confirmation On-Page */}
            {checkoutStep === 'success' && issuedTicket && (
              <div className="space-y-4 text-center">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>

                <div>
                  <h3 className="text-lg font-bold text-white font-serif">
                    {issuedTicketsCount > 1
                      ? `${issuedTicketsCount} Passes Confirmed & Issued!`
                      : 'Pass Confirmed & Issued!'}
                  </h3>
                  <p className="text-xs text-zinc-300 mt-1">
                    Your digital pass{issuedTicketsCount > 1 ? 'es have' : ' has'} been issued and sent to{' '}
                    <span className="text-[#FDE68A] font-bold">{issuedTicket.holderEmail}</span>.
                  </p>
                </div>

                {/* Luxury Dynamic Tier Digital Access Pass */}
                <DigitalTicketPass
                  ticket={issuedTicket}
                  allTierPrices={liveEvent.ticketTiers.map((t) => t.price)}
                />

                {/* Quick Pass Actions */}
                <div className="space-y-2 pt-2">
                  <Button
                    size="sm"
                    variant="gold"
                    onClick={onViewMyTickets}
                    leftIcon={<Ticket className="w-4 h-4" />}
                    className="w-full font-bold cursor-pointer"
                  >
                    View in My Passes Dashboard
                  </Button>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      variant="glass"
                      onClick={() => void handleDownloadPass()}
                      isLoading={isDownloadingPass}
                      leftIcon={<Download className="w-3.5 h-3.5" />}
                      className="text-xs cursor-pointer whitespace-nowrap"
                    >
                      {isDownloadingPass ? 'Exporting PDF...' : 'Download Pass (PDF)'}
                    </Button>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                        `${event.location.venue}, ${event.location.address}, ${event.location.city}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-mono font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5 text-[#E5A93C]" />
                      <span>GPS Route</span>
                    </a>
                  </div>

                  <button
                    onClick={() => {
                      setCheckoutStep('tier');
                      setIssuedTicket(null);
                    }}
                    className="text-xs font-mono text-zinc-400 hover:text-white pt-2 inline-block cursor-pointer"
                  >
                    + Purchase Additional Tickets
                  </button>
                </div>

              </div>
            )}

          </div>
          )}
        </div>

      </div>

      {/* Event Tags */}
      {event.tags && event.tags.length > 0 && (
        <div className="mt-12 pt-6 border-t border-white/8">
          <span className="text-xs font-mono uppercase text-zinc-400 block mb-2.5">Related Tags:</span>
          <div className="flex flex-wrap gap-2">
            {event.tags.map((tag, idx) => (
              <span 
                key={idx} 
                className="text-xs font-mono px-3 py-1 rounded-lg bg-[#141420] text-zinc-300 border border-white/8 hover:border-[#E5A93C]/40 transition-colors"
              >
                #{tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Related / More Curated Experiences */}
      {relatedEvents.length > 0 && (
        <div className="mt-12 sm:mt-16 pt-8 sm:pt-10 border-t border-white/10">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-6">
            <div>
              <span className="text-[10px] sm:text-xs font-mono uppercase text-[#E5A93C] tracking-widest block mb-1">
                More in {event.category} & {event.location.city}
              </span>
              <h3 className="text-xl sm:text-2xl font-black font-serif text-white">
                You Might Also Like
              </h3>
            </div>
            <button
              onClick={onBack}
              className="text-xs font-mono text-[#E5A93C] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
            >
              <span>View All Events</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
            {relatedEvents.map((relEvent) => (
              <EventCard
                key={relEvent.id}
                event={relEvent}
                isSaved={false}
                onToggleSave={onToggleSave}
                onSelectEvent={onSelectRelatedEvent}
                onQuickBuy={(ev) => onSelectRelatedEvent(ev)}
              />
            ))}
          </div>
        </div>
      )}

    </div>
  );
};
