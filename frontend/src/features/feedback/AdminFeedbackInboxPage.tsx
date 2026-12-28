import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Star,
  AlertCircle,
  MessageSquareHeart,
  RefreshCw,
  LogOut,
  Mail,
  Download,
  ArrowLeft,
  MessageSquareReply,
  CheckCircle2,
  Send,
  Sun,
  Moon,
  Search,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { AdminFeedbackItem, AdminFeedbackResponse, FeedbackStatus, FeedbackType } from '../../types/api';
import { formatDateTime } from '../../utils/format';
import { AppLogo } from '../../components/ui/AppLogo';
import { Button } from '../../components/ui/Button';
import { Badge, BadgeTone } from '../../components/ui/Badge';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { Textarea } from '../../components/ui/Input';
import { EmptyState } from '../../components/ui/EmptyState';

const SESSION_KEY = 'inventory-admin-feedback-key';

const typeTone: Record<FeedbackType, BadgeTone> = {
  REVIEW: 'gold',
  COMPLAINT: 'danger',
  SUGGESTION: 'teal',
};

const statusTone: Record<FeedbackStatus, BadgeTone> = {
  RECEIVED: 'forest',
  UNDER_REVIEW: 'gold',
  RESOLVED: 'emerald',
};

export function AdminFeedbackInboxPage() {
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem(SESSION_KEY) ?? '');
  const [keyInput, setKeyInput] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<AdminFeedbackResponse | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'REVIEW' | 'COMPLAINT' | 'SUGGESTION' | 'OPEN'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  // Inline Admin Reply Note editor state
  const [replyOpenId, setReplyOpenId] = useState<number | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  const loadInbox = useCallback(
    async (keyToUse: string) => {
      if (!keyToUse.trim()) return;
      setLoading(true);
      try {
        const res = await api.adminListFeedback(keyToUse.trim());
        setData(res);
        setAdminKey(keyToUse.trim());
        sessionStorage.setItem(SESSION_KEY, keyToUse.trim());
        setUnlocked(true);
      } catch (err) {
        sessionStorage.removeItem(SESSION_KEY);
        setUnlocked(false);
        setData(null);
        toast.error('Access denied', err instanceof Error ? err.message : 'Check your FEEDBACK_ADMIN_KEY.');
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (adminKey) {
      loadInbox(adminKey);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    await loadInbox(keyInput);
  };

  const handleLock = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setAdminKey('');
    setKeyInput('');
    setUnlocked(false);
    setData(null);
    setReplyOpenId(null);
    setReplyDraft('');
  };

  const handleStatusChange = async (item: AdminFeedbackItem, nextStatus: FeedbackStatus) => {
    setUpdatingId(item.id);
    try {
      await api.adminUpdateFeedbackStatus(item.id, nextStatus, adminKey);
      toast.success('Status updated', `"${item.subject}" marked as ${nextStatus.replace('_', ' ')}.`);
      await loadInbox(adminKey);
    } catch (err) {
      toast.error('Could not update status', err instanceof Error ? err.message : undefined);
    } finally {
      setUpdatingId(null);
    }
  };

  const openReplyBox = (item: AdminFeedbackItem) => {
    if (replyOpenId === item.id) {
      setReplyOpenId(null);
      setReplyDraft('');
      return;
    }
    setReplyOpenId(item.id);
    setReplyDraft(item.adminReply ?? '');
  };

  const handleSaveReply = async (item: AdminFeedbackItem, nextStatus: FeedbackStatus) => {
    setUpdatingId(item.id);
    try {
      await api.adminUpdateFeedbackStatus(item.id, nextStatus, adminKey, replyDraft);
      toast.success(
        nextStatus === 'RESOLVED' ? 'Reply sent & marked Resolved' : 'Admin reply saved',
        'The user will see your note on their "Help us build better" page.'
      );
      setReplyOpenId(null);
      setReplyDraft('');
      await loadInbox(adminKey);
    } catch (err) {
      toast.error('Could not save reply', err instanceof Error ? err.message : undefined);
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredItems = useMemo(() => {
    const list = data?.items ?? [];
    const byTab =
      filter === 'ALL'
        ? list
        : filter === 'OPEN'
        ? list.filter((i) => i.status !== 'RESOLVED')
        : list.filter((i) => i.type === filter);

    const q = searchQuery.trim().toLowerCase();
    if (!q) return byTab;
    return byTab.filter((i) =>
      [i.businessName, i.authorName, i.authorEmail, i.category, i.subject, i.message, i.adminReply]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    );
  }, [data, filter, searchQuery]);

  const exportCsv = () => {
    if (!data || data.items.length === 0) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'ID',
      'Date',
      'Type',
      'Rating',
      'Status',
      'Business',
      'Author',
      'Email',
      'Category',
      'Subject',
      'Message',
      'Admin Reply',
      'Replied At',
    ];
    const rows = data.items.map((i) =>
      [
        i.id,
        i.createdAt,
        i.type,
        i.rating ?? '',
        i.status,
        i.businessName,
        i.authorName,
        i.authorEmail ?? '',
        i.category ?? '',
        i.subject,
        i.message,
        i.adminReply ?? '',
        i.repliedAt ?? '',
      ]
        .map(esc)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventory-app-feedback-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!unlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#f3f7f5] dark:bg-[#060f0c] relative">
        <button
          type="button"
          onClick={toggleTheme}
          className="absolute top-5 right-5 inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[#c7d7cf] dark:border-[#244236] bg-white dark:bg-[#0d1b16] text-xs font-semibold text-[#294036] dark:text-[#c7ded4] hover:border-forest-500 transition-colors shadow-sm"
          aria-label="Toggle light and dark theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-gold-400" /> : <Moon className="w-4 h-4 text-forest-700" />}
          {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
        </button>
        <div className="w-full max-w-md card-surface p-7 space-y-5 shadow-xl">
          <div className="flex items-center gap-3">
            <AppLogo size="md" />
            <div>
              <h1 className="text-base font-extrabold text-[#0d1e17] dark:text-white">Developer Feedback Inbox</h1>
              <p className="text-xs text-[#5d7469] dark:text-[#8ba89c]">Private view of all user reviews, ratings &amp; complaints</p>
            </div>
          </div>

          <form onSubmit={handleUnlock} className="space-y-4">
            <PasswordInput
              label="Developer Admin Key (FEEDBACK_ADMIN_KEY)"
              placeholder="Paste your server FEEDBACK_ADMIN_KEY"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              required
            />
            <Button type="submit" loading={loading} className="w-full" icon={<ShieldCheck className="w-4 h-4" />}>
              Unlock Feedback Inbox
            </Button>
          </form>

          <div className="pt-3 border-t border-[#e2ece7] dark:border-[#1a3128] flex items-center justify-between text-xs">
            <Link to="/" className="inline-flex items-center gap-1 font-semibold text-forest-700 dark:text-forest-300 hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Inventory App
            </Link>
            <span className="text-[#738c80]">Key stays in session only</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f3f7f5] dark:bg-[#060f0c] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top bar */}
        <div className="card-surface p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-forest-800 text-gold-300">
              <MessageSquareHeart className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-[#0d1e17] dark:text-white">Developer Feedback Inbox</h1>
              <p className="text-xs text-[#5d7469] dark:text-[#8ba89c]">
                All reviews, star ratings, complaints, and suggestions submitted across every business
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => loadInbox(adminKey)} loading={loading} icon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh
            </Button>
            <Button size="sm" variant="gold" onClick={exportCsv} disabled={!data?.items.length} icon={<Download className="w-3.5 h-3.5" />}>
              Export CSV
            </Button>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#c7d7cf] dark:border-[#244236] bg-white dark:bg-[#0d1b16] text-xs font-semibold text-[#294036] dark:text-[#c7ded4] hover:border-forest-500 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-gold-400" /> : <Moon className="w-3.5 h-3.5 text-forest-700" />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <Button size="sm" variant="outline" onClick={handleLock} icon={<LogOut className="w-3.5 h-3.5" />}>
              Lock
            </Button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="card-surface p-4 border-l-4 border-l-forest-600">
            <p className="text-xs font-semibold text-[#5d7469] dark:text-[#8ba89c]">Total Submissions</p>
            <p className="text-2xl font-extrabold tabular-nums mt-1 text-[#0d1e17] dark:text-white">
              {data?.totalCount ?? 0}
            </p>
          </div>
          <div className="card-surface p-4 border-l-4 border-l-gold-500">
            <p className="text-xs font-semibold text-[#5d7469] dark:text-[#8ba89c]">Average User Rating</p>
            <p className="text-2xl font-extrabold tabular-nums mt-1 text-gold-700 dark:text-amber-300 flex items-center gap-1.5">
              <Star className="w-5 h-5 fill-gold-400 text-gold-500" />
              {data?.averageRating !== null && data?.averageRating !== undefined ? `${data.averageRating} / 5` : '—'}
            </p>
          </div>
          <div className="card-surface p-4 border-l-4 border-l-terracotta-500">
            <p className="text-xs font-semibold text-[#5d7469] dark:text-[#8ba89c]">Open Complaints</p>
            <p className="text-2xl font-extrabold tabular-nums mt-1 text-terracotta-600 dark:text-red-400 flex items-center gap-1.5">
              <AlertCircle className="w-5 h-5" />
              {data?.openComplaints ?? 0}
            </p>
          </div>
        </div>

        {/* Filters & Search Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#e7f0eb] dark:bg-[#11221b] border border-[#d6e2dc] dark:border-[#1d362c] self-start">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'COMPLAINT', label: 'Complaints' },
                { id: 'REVIEW', label: 'Reviews' },
                { id: 'SUGGESTION', label: 'Suggestions' },
                { id: 'OPEN', label: 'Unresolved' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  filter === t.id
                    ? 'bg-forest-700 text-white shadow-sm'
                    : 'text-[#4c655a] dark:text-[#8ba89c] hover:text-[#102019] dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[#6d857a] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search business, author, subject, or message..."
              aria-label="Search feedback"
              className="w-full h-10 pl-10 pr-9 rounded-xl border border-[#c7d7cf] dark:border-[#244236] bg-white dark:bg-[#0d1b16] text-xs sm:text-sm text-[#0d1e17] dark:text-white placeholder:text-[#7c9489] focus:outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#6d857a] hover:text-[#0d1e17] dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Feed */}
        <div className="card-surface overflow-hidden">
          {filteredItems.length === 0 ? (
            <EmptyState
              icon={<MessageSquareHeart className="w-6 h-6" />}
              title="No matching feedback"
              description="User reviews, ratings, and complaints will appear here as soon as they are submitted."
            />
          ) : (
            <div className="divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
              {filteredItems.map((item) => {
                const isReplying = replyOpenId === item.id;
                return (
                  <div key={item.id} className="p-5 space-y-3.5">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={typeTone[item.type]}>{item.type}</Badge>
                          <Badge tone={statusTone[item.status]}>{item.status.replace('_', ' ')}</Badge>
                          {item.category && <Badge tone="neutral">{item.category}</Badge>}
                          {item.rating !== null && (
                            <span className="inline-flex items-center gap-0.5 ml-1">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${
                                    s <= item.rating! ? 'fill-gold-400 text-gold-500' : 'text-[#cbd9d2] dark:text-[#244035]'
                                  }`}
                                />
                              ))}
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-extrabold text-[#0d1e17] dark:text-white">{item.subject}</h3>
                        <p className="text-xs sm:text-sm text-[#435b50] dark:text-[#a8c2b7] leading-relaxed whitespace-pre-wrap">
                          {item.message}
                        </p>

                        {/* Existing saved Admin Reply Note */}
                        {item.adminReply && !isReplying && (
                          <div className="mt-2 p-3.5 rounded-xl bg-forest-50 dark:bg-forest-950/60 border border-forest-200 dark:border-forest-800 space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-forest-800 dark:text-emerald-300">
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Your Reply (visible to user)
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

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#647d72] dark:text-[#86a497] pt-1">
                          <span className="font-bold text-forest-800 dark:text-forest-300">{item.businessName}</span>
                          <span>·</span>
                          <span>{item.authorName}</span>
                          {item.authorEmail && (
                            <>
                              <span>·</span>
                              <a
                                href={`mailto:${item.authorEmail}?subject=${encodeURIComponent('Re: ' + item.subject)}`}
                                className="inline-flex items-center gap-1 text-forest-700 dark:text-emerald-400 hover:underline font-semibold"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                {item.authorEmail}
                              </a>
                            </>
                          )}
                          <span>·</span>
                          <span>{formatDateTime(item.createdAt)}</span>
                        </div>
                      </div>

                      {/* Status & Reply controls */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant={isReplying ? 'gold' : 'secondary'}
                          onClick={() => openReplyBox(item)}
                          icon={<MessageSquareReply className="w-3.5 h-3.5" />}
                        >
                          {item.adminReply ? 'Edit Reply' : 'Reply'}
                        </Button>
                        {(['RECEIVED', 'UNDER_REVIEW', 'RESOLVED'] as FeedbackStatus[]).map((st) => (
                          <Button
                            key={st}
                            size="sm"
                            variant={item.status === st ? 'primary' : 'outline'}
                            disabled={item.status === st || updatingId === item.id}
                            onClick={() => handleStatusChange(item, st)}
                          >
                            {st === 'UNDER_REVIEW' ? 'Under Review' : st === 'RESOLVED' ? 'Resolved' : 'Received'}
                          </Button>
                        ))}
                      </div>
                    </div>

                    {/* Inline Admin Reply Note Box */}
                    {isReplying && (
                      <div className="p-4 rounded-xl bg-[#f5f9f7] dark:bg-[#091511] border border-[#cde0d6] dark:border-[#1e3a2f] space-y-3">
                        <Textarea
                          label="Admin Reply Note (shown directly to the user on their Help us build better page)"
                          rows={3}
                          placeholder="e.g. Thanks for reporting this! We fixed the layout spacing in today's update."
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-[#6d857a] tabular-nums">
                            {replyDraft.length} / 2000 · Leave blank and save to remove note
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setReplyOpenId(null);
                                setReplyDraft('');
                              }}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={updatingId === item.id}
                              onClick={() =>
                                handleSaveReply(item, item.status === 'RECEIVED' ? 'UNDER_REVIEW' : item.status)
                              }
                              icon={<Send className="w-3.5 h-3.5" />}
                            >
                              Save Reply
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              loading={updatingId === item.id}
                              onClick={() => handleSaveReply(item, 'RESOLVED')}
                              icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            >
                              Save Reply &amp; Resolve
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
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
