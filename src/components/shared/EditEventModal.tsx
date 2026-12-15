import React, { useEffect, useState } from 'react';
import { EventCategory, EventItem } from '../../types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { BANK_LIST } from '../../utils/banks';
import { ApiError, getEventById, isApiConfigured } from '../../services/api';

const categories: EventCategory[] = [
  'Music',
  'Nightlife',
  'Comedy',
  'Campus',
  'Tech',
  'Business',
  'Gaming',
  'Masterclass',
  'VIP & Luxury',
];

interface EditEventModalProps {
  event: EventItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (event: EventItem, imageFile?: File | null) => Promise<void> | void;
}

export const EditEventModal: React.FC<EditEventModalProps> = ({
  event,
  isOpen,
  onClose,
  onSave,
}) => {
  const [formData, setFormData] = useState<EventItem | null>(event);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageError, setImageError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setFormData(event);
    setImageFile(null);
    setImageError('');
    setSaveError('');

    if (isOpen && event && isApiConfigured()) {
      getEventById(event.id)
        .then((fullEvent) => {
          if (!active) return;
          setFormData(fullEvent);
        })
        .catch(() => {
          // Keep passed event data if fetch fails
        });
    }

    return () => {
      active = false;
    };
  }, [event, isOpen]);

  const handleImageChange = (file?: File) => {
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setImageError('Choose a JPG, PNG, WebP, or GIF image.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setImageError('Image must be 5 MB or smaller.');
      return;
    }

    setImageFile(file);

    const reader = new FileReader();
    reader.onload = () => {
      const imageData = reader.result;
      if (typeof imageData !== 'string' || !imageData.startsWith('data:image/')) {
        setImageError('The selected image could not be loaded. Please try another file.');
        return;
      }

      setFormData((current) => (current ? { ...current, image: imageData } : current));
      setImageError('');
    };
    reader.onerror = () => {
      setImageError('The selected image could not be loaded. Please try another file.');
    };
    reader.readAsDataURL(file);
  };

  if (!formData) return null;

  const updateForm = (update: Partial<EventItem>) => {
    setFormData((current) => (current ? { ...current, ...update } : current));
  };

  const updateLocation = (update: Partial<EventItem['location']>) => {
    setFormData((current) =>
      current ? { ...current, location: { ...current.location, ...update } } : current
    );
  };

  const updatePayout = (update: Partial<NonNullable<EventItem['payout']>>) => {
    setFormData((current) =>
      current
        ? {
            ...current,
            payout: {
              bank: current.payout?.bank || '',
              accountName: current.payout?.accountName || '',
              accountNumber: current.payout?.accountNumber || '',
              ...update,
            },
          }
        : current
    );
  };

  const handleTierChange = (
    tierId: string,
    field: 'name' | 'price' | 'total',
    value: string
  ) => {
    setFormData((current) => {
      if (!current) return current;
      const updatedTiers = current.ticketTiers.map((tier) => {
        if (tier.id !== tierId) return tier;
        if (field === 'name') return { ...tier, name: value };
        if (field === 'price') return { ...tier, price: Number(value) || 0 };
        const cap = Number(value) || 0;
        return { ...tier, total: cap, available: cap };
      });
      const validPrices = updatedTiers.map((t) => t.price).filter((p) => !Number.isNaN(p));
      const nextStartingPrice = validPrices.length > 0 ? Math.min(...validPrices) : current.startingPrice;
      const primaryTierPrice = updatedTiers.length > 0 ? String(updatedTiers[0].price ?? 0) : current.backendPrices?.price;

      return {
        ...current,
        startingPrice: nextStartingPrice,
        backendPrices: current.backendPrices
          ? { ...current.backendPrices, price: primaryTierPrice ?? current.backendPrices.price }
          : undefined,
        ticketTiers: updatedTiers,
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');

    if (
      isApiConfigured() &&
      (!formData.payout?.accountName?.trim() ||
        !formData.payout?.accountNumber?.trim() ||
        !formData.payout?.bank?.trim())
    ) {
      setSaveError('Please fill in all payout information (Bank, Account Name, Account Number).');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(
        {
          ...formData,
          slug: `${formData.title
            .toLowerCase()
            .trim()
            .replace(/[^\w\s-]/g, '')
            .replace(/\s+/g, '-')}-${formData.id}`,
          tags: [
            ...new Set([
              ...formData.tags.filter(
                (tag) => tag !== event?.category && tag !== event?.location.city
              ),
              formData.category,
              formData.location.city,
            ]),
          ],
        },
        imageFile
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : (err as Error).message || 'Could not save event updates.';
      setSaveError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const editableTables = formData.ticketTiers.filter((t) => t.tableId !== undefined);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Event Details"
      subtitle="Only the organizer who created this event can make changes."
      maxWidth="3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Event Title"
          value={formData.title}
          required
          onChange={(e) => updateForm({ title: e.target.value })}
        />
        <Input
          label="Tagline"
          value={formData.tagline}
          onChange={(e) => updateForm({ tagline: e.target.value })}
        />
        <label className="flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Description
          <textarea
            value={formData.description}
            rows={4}
            onChange={(e) => updateForm({ description: e.target.value })}
            className="w-full resize-y rounded-xl border border-white/10 bg-[#101018] px-4 py-3 text-sm font-normal normal-case tracking-normal text-zinc-100 placeholder:text-zinc-500 focus:border-[#E5A93C] focus:outline-none focus:ring-2 focus:ring-[#E5A93C]/20"
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Category
            <select
              value={formData.category}
              onChange={(e) => updateForm({ category: e.target.value as EventCategory })}
              className="w-full rounded-xl border border-white/10 bg-[#101018] px-4 py-3 text-sm text-zinc-100 focus:border-[#E5A93C] focus:outline-none"
            >
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <Input
            label="Event Date"
            type="date"
            value={formData.date.slice(0, 10)}
            required
            onChange={(e) => updateForm({ date: e.target.value })}
          />
          <Input
            label="Start Time"
            value={formData.time}
            required
            onChange={(e) => updateForm({ time: e.target.value })}
          />
          <Input
            label="End Time"
            value={formData.timeOut || ''}
            placeholder="23:59"
            onChange={(e) => updateForm({ timeOut: e.target.value })}
          />
          <Input
            label="Venue"
            value={formData.location.venue}
            required
            onChange={(e) => updateLocation({ venue: e.target.value })}
          />
          <Input
            label="City"
            value={formData.location.city}
            required
            onChange={(e) => updateLocation({ city: e.target.value })}
          />
        </div>
        <Input
          label="Street Address"
          value={formData.location.address}
          onChange={(e) => updateLocation({ address: e.target.value })}
        />

        {/* Payout Information */}
        <div className="border-t border-white/10 pt-4 space-y-3">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[#E5A93C]">
            Payout Information
          </span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Bank Name
              <select
                value={formData.payout?.bank || ''}
                onChange={(e) => updatePayout({ bank: e.target.value })}
                className="w-full rounded-xl border border-white/10 bg-[#101018] px-3 py-3 text-xs text-zinc-100 focus:border-[#E5A93C] focus:outline-none"
              >
                <option value="">Select Bank</option>
                {BANK_LIST.map((bank) => (
                  <option key={bank} value={bank}>
                    {bank}
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Account Name"
              value={formData.payout?.accountName || ''}
              onChange={(e) => updatePayout({ accountName: e.target.value })}
            />
            <Input
              label="Account Number"
              value={formData.payout?.accountNumber || ''}
              onChange={(e) => updatePayout({ accountNumber: e.target.value })}
            />
          </div>
        </div>

        {/* Editable Ticket Tables */}
        {editableTables.length > 0 && (
          <div className="border-t border-white/10 pt-4 space-y-3">
            <span className="block text-xs font-semibold uppercase tracking-wider text-[#E5A93C]">
              Ticket Tiers / Tables
            </span>
            {editableTables.map((tier) => (
              <div
                key={tier.id}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-white/5 border border-white/10"
              >
                <Input
                  label="Tier Name"
                  value={tier.name}
                  onChange={(e) => handleTierChange(tier.id, 'name', e.target.value)}
                />
                <Input
                  label="Price (₦)"
                  type="number"
                  value={tier.price}
                  onChange={(e) => handleTierChange(tier.id, 'price', e.target.value)}
                />
                <Input
                  label="Capacity"
                  type="number"
                  value={tier.total}
                  onChange={(e) => handleTierChange(tier.id, 'total', e.target.value)}
                />
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <label
            htmlFor="edit-event-image"
            className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
          >
            Event Cover Image
          </label>
          <div className="h-48 overflow-hidden rounded-xl border border-white/10 bg-white/5">
            <img
              src={formData.image}
              alt={`${formData.title} cover preview`}
              className="h-full w-full object-cover"
            />
          </div>
          <input
            id="edit-event-image"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => handleImageChange(e.target.files?.[0])}
            aria-describedby="edit-event-image-help"
            className="w-full rounded-xl border border-white/10 bg-[#101018] p-3 text-sm text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-[#E5A93C] file:px-3 file:py-2 file:text-xs file:font-bold file:text-black"
          />
          <p
            id="edit-event-image-help"
            className={`text-xs ${imageError ? 'text-rose-400' : 'text-zinc-500'}`}
          >
            {imageError || 'Optional: upload a JPG, PNG, WebP, or GIF up to 5 MB.'}
          </p>
        </div>

        {saveError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
            {saveError}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="gold" isLoading={isSaving} disabled={Boolean(imageError)}>
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
