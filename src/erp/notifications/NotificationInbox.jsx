import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { BellRing, CheckCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../api';
import { ConfirmDialog, Modal } from '../components/ui';
import { resolveNotificationRoute } from './notificationRoute';
import { SwipeNotificationCard } from './SwipeNotificationCard';

function formatWhen(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Unread notifications as cards. Opening one marks it read and goes to its page, after which
 * it leaves the list. Drag right to mark read, left to delete. "Clear all" marks everything read.
 */
export function NotificationInbox() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // Cards acted on vanish at once; they come back only if the server call fails.
  const [hidden, setHidden] = useState(() => new Set());
  const [confirmClear, setConfirmClear] = useState(false);
  const [detail, setDetail] = useState(null);

  const inbox = useQuery({
    queryKey: ['notifications', 'inbox', 'unread'],
    queryFn: async () => (await api.get('/notifications', { params: { unread: 'true', limit: 100 } })).data.data,
    refetchInterval: 60_000,
  });
  const rows = useMemo(
    () => (Array.isArray(inbox.data) ? inbox.data : []).filter((n) => !n.readAt && !hidden.has(n.id)),
    [inbox.data, hidden],
  );

  const toggleHidden = (ids, hide) => setHidden((prev) => {
    const next = new Set(prev);
    ids.forEach((id) => (hide ? next.add(id) : next.delete(id)));
    return next;
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
  };

  const action = useMutation({
    mutationFn: ({ run }) => run(),
    onMutate: ({ ids }) => toggleHidden(ids, true),
    onError: (error, { ids }) => {
      toggleHidden(ids, false);
      toast.error(errorMessage(error));
    },
    onSettled: refresh,
  });

  const markRead = (id) => action.mutate({ ids: [id], run: () => api.patch(`/notifications/${id}/read`) });
  const remove = (id) => action.mutate({ ids: [id], run: () => api.delete(`/notifications/${id}`) });
  const clearAll = () => {
    action.mutate({ ids: rows.map((n) => n.id), run: () => api.patch('/notifications/read-all') });
    setConfirmClear(false);
  };

  const open = (note) => {
    markRead(note.id);
    const to = resolveNotificationRoute(note);
    // Not about a module (e.g. a general announcement): show the full text instead.
    if (to) navigate(to);
    else setDetail(note);
  };

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[#667085]">
          {rows.length > 0
            ? 'Click a card to open it · drag right to mark read · drag left to delete'
            : null}
        </p>
        {rows.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary hover:bg-primary/15"
          >
            <CheckCheck size={16} /> Clear all
          </button>
        )}
      </div>

      {inbox.isLoading && <p className="text-sm text-[#667085]">Loading notifications…</p>}
      {inbox.isError && (
        <p className="text-sm text-[#DC2626]">
          {errorMessage(inbox.error)}{' '}
          <button type="button" className="font-semibold text-primary" onClick={() => inbox.refetch()}>Retry</button>
        </p>
      )}

      {!inbox.isLoading && !inbox.isError && rows.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#E4E7EC] bg-white px-4 py-12 text-center">
          <BellRing size={28} className="text-[#98A2B3]" />
          <p className="font-semibold text-[#101828]">You are all caught up</p>
          <p className="text-sm text-[#667085]">New notifications will show here.</p>
        </div>
      )}

      <ul className="space-y-1.5">
        {rows.map((note) => (
          <li key={note.id}>
            <SwipeNotificationCard onOpen={() => open(note)} onRead={() => markRead(note.id)} onDelete={() => remove(note.id)}>
              <div className="relative flex gap-3 overflow-hidden rounded-xl border border-[#E4E7EC] bg-white py-2.5 pl-4 pr-3 transition-colors hover:border-[#D6E4FF] hover:bg-[#F8FAFF]">
                <span className="absolute inset-y-0 left-0 w-[3px] bg-primary" aria-hidden />
                                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <span className="truncate text-sm font-semibold text-[#101828]">{note.title}</span>
                    <span className="shrink-0 text-xs text-[#667085]">{formatWhen(note.createdAt)}</span>
                  </div>
                  {note.body && <div className="mt-0.5 line-clamp-2 text-sm text-[#667085]">{note.body}</div>}
                  {note.category && <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-primary">{String(note.category).replace(/[_-]/g, ' ')}</div>}
                </div>
              </div>
            </SwipeNotificationCard>
          </li>
        ))}
      </ul>

      <Modal open={Boolean(detail)} title={detail?.title || 'Notification'} size="sm" onClose={() => setDetail(null)}>
        {detail?.createdAt && <p className="text-xs text-[#667085]">{formatWhen(detail.createdAt)}</p>}
        {detail?.body && <p className="mt-2 whitespace-pre-line text-sm text-[#344054]">{detail.body}</p>}
      </Modal>

      <ConfirmDialog
        open={confirmClear}
        title="Clear all notifications?"
        message="All notifications will be marked as read and removed from this list."
        confirmLabel="Clear all"
        tone="danger"
        onConfirm={clearAll}
        onClose={() => setConfirmClear(false)}
      />
    </section>
  );
}
