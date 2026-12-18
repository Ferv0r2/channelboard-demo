import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Info, X } from 'lucide-react';
import { CHANNEL_NAME, type Channel } from '../domain/types';

export function ChannelDot({ channel }: { channel: Channel }) {
  return <span className={`dot ch-${channel}`} aria-hidden="true" />;
}

export function ChannelLabel({ channel }: { channel: Channel }) {
  return (
    <span className="ch-label">
      <ChannelDot channel={channel} />
      {CHANNEL_NAME[channel]}
    </span>
  );
}

/** Hover hint. Decorative: callers expose the same text to assistive tech, for example through aria-description. */
export function InfoTip({ text }: { text: string }) {
  return (
    <span className="infotip" aria-hidden="true">
      <Info size={13} />
      <span className="infotip-bubble">{text}</span>
    </span>
  );
}

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Card({ title, actions, children, className = '', flush }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`card ${flush ? 'card-flush' : ''} ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <p className="empty-title">{title}</p>
      {children && <p className="empty-body">{children}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ w = '100%', h = 14, r = 6 }: { w?: number | string; h?: number; r?: number }) {
  return <span className="skel" style={{ width: w, height: h, borderRadius: r }} />;
}

/** Trigger plus floating panel. Closes on outside click and Escape. */
export function Dropdown({
  trigger,
  children,
  align = 'left',
  label,
}: {
  trigger: (open: boolean) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div className="dd" ref={ref}>
      <span onClick={() => setOpen((o) => !o)}>{trigger(open)}</span>
      {open && (
        <div className={`dd-panel dd-${align}`} role="dialog" aria-label={label}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        <footer className="modal-foot">{footer}</footer>
      </div>
    </div>
  );
}

const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const notify = useCallback((m: string) => {
    setMessage(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 3200);
  }, []);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </ToastContext.Provider>
  );
}

// Portraits are AI-generated people who do not exist, keyed by "first-last".
const PHOTOS = import.meta.glob<string>('../assets/people/*.jpg', { eager: true, import: 'default' });

function photoFor(name: string, email: string): string | undefined {
  const key = (name || email.split('@')[0] || '').toLowerCase().replace(/[\s.]+/g, '-');
  return PHOTOS[`../assets/people/${key}.jpg`];
}

export function Avatar({ name, email = '', muted = false, size = 32 }: { name: string; email?: string; muted?: boolean; size?: number }) {
  const photo = photoFor(name, email);
  const cls = `avatar ${muted ? 'avatar-muted' : ''}`;
  if (photo) return <img className={`${cls} avatar-photo`} src={photo} width={size} height={size} alt="" aria-hidden="true" />;
  return (
    <span className={cls} style={size === 32 ? undefined : { width: size, height: size }}>
      {initials(name, email)}
    </span>
  );
}

export function initials(name: string, email: string): string {
  const src = name || email;
  const parts = src.split(/[\s.@]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function download(fileName: string, data: Blob | string) {
  const blob = typeof data === 'string' ? new Blob([data], { type: 'text/csv;charset=utf-8' }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
