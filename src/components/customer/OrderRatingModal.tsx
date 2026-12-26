'use client';

import React, { useState } from 'react';
import {
  Star,
  CheckCircle2,
  Loader2,
  Store,
  Sparkles,
} from 'lucide-react';

interface OrderRatingModalProps {
  orderId: string;
  customerId: string;
  shopId: string;
  shopName?: string;
  isOpen: boolean;
  onClose: () => void;
  onRated: (rating: number, comment?: string) => void;
}

export function OrderRatingModal({
  orderId,
  customerId,
  shopId,
  shopName,
  isOpen,
  onClose,
  onRated,
}: OrderRatingModalProps) {
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          customerId,
          shopId,
          rating,
          comment,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit review.');

      onRated(rating, comment);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Error saving review.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Rate Print Experience
            </span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 font-bold"
          >
            ×
          </button>
        </div>

        <div className="text-center space-y-1">
          <h3 className="text-base font-black text-slate-900 dark:text-white">
            {shopName || 'How were your prints?'}
          </h3>
          <p className="text-xs text-slate-500">
            Order #{orderId}. Your rating helps students find the best Xerox shops.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Star selector */}
          <div className="flex items-center justify-center gap-2 py-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className="p-1 hover:scale-125 transition transform"
              >
                <Star
                  className={`w-8 h-8 ${
                    star <= rating
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-300 dark:text-slate-700'
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="text-center">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
              {rating === 5 && '⭐️⭐️⭐️⭐️⭐️ Excellent quality & fast!'}
              {rating === 4 && '⭐️⭐️⭐️⭐️ Very good!'}
              {rating === 3 && '⭐️⭐️⭐️ Average quality'}
              {rating === 2 && '⭐️⭐️ Could be better'}
              {rating === 1 && '⭐️ Poor experience'}
            </span>
          </div>

          <div>
            <textarea
              placeholder="Leave a comment (e.g. Crisp prints, fast pickup, polite owner)..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              className="w-full text-xs p-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-blue-600 resize-none"
            />
          </div>

          {errorMessage && (
            <p className="text-xs text-rose-600 text-center">{errorMessage}</p>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold"
            >
              Skip
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-[2] py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-md shadow-blue-500/20 disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>Submit Rating</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
