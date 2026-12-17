import { useRef, useState } from 'react';
import { Lock, Paperclip, Send, X } from 'lucide-react';
import { Badge, Button, cx } from '../../../components/ui';
import { downloadAttachment } from './supportLib';

/* Ticket conversation + reply box, shared by the Super Admin queue and the school help desk. */

const when = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

function Attachments({ files }) {
  if (!files?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {files.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => downloadAttachment(f.downloadUrl, f.originalFileName)}
          className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-0.5 text-xs text-ink-soft hover:border-primary hover:text-primary"
        >
          <Paperclip size={12} aria-hidden="true" /> {f.originalFileName}
        </button>
      ))}
    </div>
  );
}

export function TicketThread({ ticket, viewer = 'school' }) {
  const opening = {
    id: 'opening', body: ticket.description, kind: 'reply', isInternal: false, createdAt: ticket.createdAt,
    author: { name: ticket.raisedBy?.name, type: 'school' },
    attachments: (ticket.attachments || []).filter((a) => !a.messageId),
  };
  const messages = [opening, ...(ticket.messages || [])];
  return (
    <ol className="space-y-3" aria-label="Conversation">
      {messages.map((m) => {
        if (m.kind === 'status') {
          return <li key={m.id} className="text-center text-xs text-ink-muted">{m.body} · {m.author?.name} · {when(m.createdAt)}</li>;
        }
        const mine = (viewer === 'platform') === (m.author?.type === 'platform');
        return (
          <li key={m.id} className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
            <div className={cx(
              'max-w-[85%] rounded-2xl border px-4 py-3 text-sm',
              m.isInternal ? 'border-warning-200 bg-warning-50' : mine ? 'border-primary-100 bg-primary-50' : 'border-line bg-white',
            )}
            >
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <span className="font-semibold text-ink-strong">{m.author?.name || 'User'}</span>
                {m.author?.type === 'platform' && <Badge tone="primary">Support</Badge>}
                {m.isInternal && <Badge tone="amber"><Lock size={10} aria-hidden="true" /> Internal note</Badge>}
                {m.kind === 'reopen' && <Badge tone="blue">Reopened</Badge>}
                <span>{when(m.createdAt)}</span>
              </div>
              <p className="whitespace-pre-wrap break-words text-ink-body">{m.body}</p>
              <Attachments files={m.attachments} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** onSend({ body, files, isInternal }) must return a promise. */
export function ReplyBox({ onSend, busy, allowInternal = false, disabled, placeholder = 'Write a reply…' }) {
  const [body, setBody] = useState('');
  const [files, setFiles] = useState([]);
  const [internal, setInternal] = useState(false);
  const input = useRef(null);
  const send = async () => {
    if (!body.trim()) return;
    await onSend({ body: body.trim(), files, isInternal: internal });
    setBody(''); setFiles([]); setInternal(false);
  };
  return (
    <div className={cx('rounded-2xl border p-3', internal ? 'border-warning-200 bg-warning-50' : 'border-line bg-white')}>
      <textarea
        aria-label="Reply"
        className="w-full resize-y bg-transparent text-sm outline-none"
        rows={3}
        value={body}
        disabled={disabled}
        placeholder={internal ? 'Internal note — the school never sees this' : placeholder}
        onChange={(e) => setBody(e.target.value)}
      />
      {files.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <span key={`${f.name}-${i}`} className="inline-flex items-center gap-1 rounded-full bg-surface-sunken px-2 py-0.5 text-xs">
              {f.name}
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X size={12} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <input ref={input} type="file" multiple hidden onChange={(e) => { setFiles([...files, ...Array.from(e.target.files || [])].slice(0, 5)); e.target.value = ''; }} accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp,.gif" />
          <Button variant="ghost" size="sm" onClick={() => input.current?.click()} disabled={disabled || files.length >= 5}><Paperclip size={14} /> Attach</Button>
          {allowInternal && (
            <label className="flex items-center gap-1.5 text-xs text-ink-soft">
              <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> Internal note
            </label>
          )}
        </div>
        <Button size="sm" onClick={send} loading={busy} disabled={disabled || !body.trim()}><Send size={14} /> {internal ? 'Add note' : 'Send'}</Button>
      </div>
    </div>
  );
}
