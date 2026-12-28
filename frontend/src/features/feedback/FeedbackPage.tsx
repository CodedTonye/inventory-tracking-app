import React, { useCallback, useEffect, useState } from 'react';
import {
  MessageSquareHeart,
  Star,
  AlertCircle,
  Lightbulb,
  Send,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { api, ApiError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { FeedbackResponse, FeedbackStatus, FeedbackType } from '../../types/api';
import { formatDateTime } from '../../utils/format';
import { Button } from '../../components/ui/Button';
import { Badge, BadgeTone } from '../../components/ui/Badge';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { EmptyState } from '../../components/ui/EmptyState';

const CATEGORIES = [
  'General Experience',
  'Sales Counter & Receipts',
  'Products & Label Scanner',
  'Stock Ledger & Alerts',
  'AI Business Analysis & Reports',
  'Account, Team & Speed',
  'Other',
];

const RATING_LABELS: Record<number, string> = {
  1: '1 / 5 — Needs major improvement',
  2: '2 / 5 — Below expectations',
  3: '3 / 5 — Good, could be smoother',
  4: '4 / 5 — Very good',
  5: '5 / 5 — Excellent!',
};

const typeMeta: Record<FeedbackType, { label: string; tone: BadgeTone }> = {
  REVIEW: { label: 'Review & Rating', tone: 'gold' },
  COMPLAINT: { label: 'Complaint', tone: 'danger' },
  SUGGESTION: { label: 'Suggestion', tone: 'teal' },
};

const statusMeta: Record<FeedbackStatus, { label: string; tone: BadgeTone }> = {
  RECEIVED: { label: 'Received', tone: 'forest' },
  UNDER_REVIEW: { label: 'Under Review', tone: 'gold' },
  RESOLVED: { label: 'Resolved', tone: 'emerald' },
};

export function FeedbackPage() {
  const toast = useToast();

  const [type, setType] = useState<FeedbackType>('REVIEW');
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [history, setHistory] = useState<FeedbackResponse[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setHistory(await api.listFeedback());
    } catch (err) {
      toast.error('Could not load feedback history', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (type === 'REVIEW' && (!rating || rating < 1 || rating > 5)) {
      errs.rating = 'Please pick a 1 to 5 star rating';
    }
    if (subject.trim().length < 3) {
      errs.subject = 'Please enter a short title (at least 3 characters)';
    }
    if (message.trim().length < 10) {
      errs.message = 'Please share a bit more detail (at least 10 characters)';
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    try {
      await api.submitFeedback({
        type,
        category,
        rating: rating > 0 ? rating : null,
        subject: subject.trim(),
        message: message.trim(),
      });
      toast.success(
        type === 'COMPLAINT' ? 'Complaint logged' : 'Thank you for your feedback!',
        'Your input has been recorded to help us improve Inventory App.'
      );
      setSubject('');
      setMessage('');
      setRating(type === 'REVIEW' ? 5 : 0);
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.errors) setFieldErrors(err.errors);
      toast.error('Could not submit feedback', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const activeStars = hoverRating || rating;

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header Hero */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#062d22] via-[#0b4736] to-[#083528] text-white p-6 sm:p-7 border border-forest-800 shadow-soft">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-2xl bg-white/10 border border-gold-400/35 text-gold-300 shrink-0">
              <MessageSquareHeart className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">Help Us Build Better</h2>
              <p className="text-xs sm:text-sm text-forest-100/80 mt-1 max-w-2xl leading-relaxed">
                Rate your experience, leave a review, report a complaint or bug, or suggest what we should build next for your business.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs font-semibold text-gold-200 shrink-0 self-start sm:self-center">
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            <span>{history.length} submission{history.length === 1 ? '' : 's'} logged</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Submission Form */}
        <form onSubmit={handleSubmit} noValidate className="lg:col-span-7 card-surface p-6 space-y-5">
          {/* Submission Type Cards */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#324a40] dark:text-[#b4cdc2]">
              What would you like to share?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'REVIEW' as FeedbackType,
                    title: 'Review & Rating',
                    desc: 'Rate how the app works for you',
                    icon: <Star className="w-4 h-4" />,
                  },
                  {
                    id: 'COMPLAINT' as FeedbackType,
                    title: 'Complaint / Issue',
                    desc: 'Report a problem or frustration',
                    icon: <AlertCircle className="w-4 h-4" />,
                  },
                  {
                    id: 'SUGGESTION' as FeedbackType,
                    title: 'Feature Idea',
                    desc: 'Suggest an improvement',
                    icon: <Lightbulb className="w-4 h-4" />,
                  },
                ]
              ).map((opt) => {
                const selected = type === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setType(opt.id);
                      setFieldErrors({});
                      if (opt.id === 'REVIEW' && rating === 0) setRating(5);
                      if (opt.id !== 'REVIEW') setRating(0);
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      selected
                        ? 'bg-forest-700 text-white border-forest-700 shadow-sm'
                        : 'bg-[#f6faf8] dark:bg-[#0a1612] border-[#d6e2dc] dark:border-[#1f392f] text-[#102019] dark:text-[#e6f2ed] hover:border-forest-500'
                    }`}
                  >
                    <div className={`mb-1.5 ${selected ? 'text-gold-300' : 'text-forest-700 dark:text-forest-300'}`}>
                      {opt.icon}
                    </div>
                    <p className="text-xs font-extrabold">{opt.title}</p>
                    <p className={`text-[11px] mt-0.5 ${selected ? 'text-forest-100/80' : 'text-[#647d72] dark:text-[#8ba89c]'}`}>
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive 1-5 Star Rating */}
          <div className="p-4 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] border border-[#e0ebe5] dark:border-[#1b332a] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#324a40] dark:text-[#b4cdc2]">
                Star Rating {type === 'REVIEW' ? '*' : '(optional)'}
              </label>
              <span className="text-xs font-bold text-gold-700 dark:text-amber-300">
                {activeStars > 0 ? RATING_LABELS[activeStars] : 'No rating selected'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = star <= activeStars;
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => {
                      setRating(star);
                      setFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.rating;
                        return next;
                      });
                    }}
                    aria-label={`Rate ${star} out of 5 stars`}
                    className="p-1 rounded-lg transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-gold-400/50"
                  >
                    <Star
                      className={`w-7 h-7 transition-colors ${
                        filled
                          ? 'fill-gold-400 text-gold-500'
                          : 'text-[#b7cbc1] dark:text-[#2a4a3d]'
                      }`}
                    />
                  </button>
                );
              })}
              {type !== 'REVIEW' && rating > 0 && (
                <button
                  type="button"
                  onClick={() => setRating(0)}
                  className="ml-2 text-[11px] font-semibold text-[#647d72] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            {fieldErrors.rating && <p className="text-xs font-medium text-terracotta-600">{fieldErrors.rating}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="App Area / Category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>

            <Input
              label="Short Title / Subject *"
              placeholder={
                type === 'COMPLAINT'
                  ? 'e.g. Receipt took long to load'
                  : type === 'SUGGESTION'
                  ? 'e.g. Add WhatsApp receipt sharing'
                  : 'e.g. Loving the expiry radar'
              }
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setFieldErrors((p) => ({ ...p, subject: '' }));
              }}
              error={fieldErrors.subject}
              required
            />
          </div>

          <div>
            <Textarea
              label={type === 'COMPLAINT' ? 'Describe the issue *' : 'Your review or details *'}
              rows={4}
              placeholder={
                type === 'COMPLAINT'
                  ? 'Tell us what happened, which page you were on, and what you expected...'
                  : 'Share what works well or what would make Inventory App even more helpful for your shop...'
              }
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setFieldErrors((p) => ({ ...p, message: '' }));
              }}
              error={fieldErrors.message}
              required
            />
            <p className="mt-1 text-right text-[11px] text-[#6d857a] tabular-nums">{message.length} / 2000</p>
          </div>

          <div className="flex justify-end pt-2 border-t border-[#e2ece7] dark:border-[#1a3128]">
            <Button type="submit" size="lg" loading={submitting} icon={<Send className="w-4 h-4" />}>
              {type === 'COMPLAINT'
                ? 'Submit Complaint'
                : type === 'SUGGESTION'
                ? 'Send Suggestion'
                : 'Submit Review & Rating'}
            </Button>
          </div>
        </form>

        {/* Submitted History */}
        <div className="lg:col-span-5 card-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-[#e2ece7] dark:border-[#1a3128] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#102019] dark:text-white">Recent Submissions</h3>
              <p className="text-xs text-[#5d7469] dark:text-[#8ba89c]">Your business's reviews, ratings &amp; complaints</p>
            </div>
            <Clock className="w-4 h-4 text-[#6d857a]" />
          </div>

          {loading ? (
            <div className="p-10 text-center text-xs text-[#647d72]">Loading submissions...</div>
          ) : history.length === 0 ? (
            <EmptyState
              icon={<MessageSquareHeart className="w-6 h-6" />}
              title="No feedback sent yet"
              description="Submit your first review, rating, or complaint using the form."
            />
          ) : (
            <div className="divide-y divide-[#ebf2ee] dark:divide-[#172c24] max-h-[540px] overflow-y-auto">
              {history.map((item) => {
                const tm = typeMeta[item.type];
                const sm = statusMeta[item.status];
                return (
                  <div key={item.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={tm.tone}>{tm.label}</Badge>
                        {item.category && <Badge tone="neutral">{item.category}</Badge>}
                      </div>
                      <Badge tone={sm.tone}>{sm.label}</Badge>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#102019] dark:text-white">{item.subject}</p>
                      {item.rating !== null && (
                        <span className="inline-flex items-center gap-0.5 shrink-0" aria-label={`${item.rating} stars`}>
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= item.rating!
                                  ? 'fill-gold-400 text-gold-500'
                                  : 'text-[#cbd9d2] dark:text-[#244035]'
                              }`}
                            />
                          ))}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#4f675c] dark:text-[#9cb7ab] leading-relaxed whitespace-pre-wrap">
                      {item.message}
                    </p>

                    {item.adminReply && (
                      <div className="mt-2 p-3 rounded-xl bg-forest-50 dark:bg-forest-950/70 border border-forest-200 dark:border-forest-800 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-forest-800 dark:text-emerald-300">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Response from Inventory App Team
                          </span>
                          {item.repliedAt && (
                            <span className="font-normal text-[#647d72] dark:text-[#86a497]">
                              {formatDateTime(item.repliedAt)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#193328] dark:text-[#d7ebe2] leading-relaxed whitespace-pre-wrap">
                          {item.adminReply}
                        </p>
                      </div>
                    )}

                    <p className="text-[11px] text-[#738c80] dark:text-[#789689]">
                      {item.authorName} · {formatDateTime(item.createdAt)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
