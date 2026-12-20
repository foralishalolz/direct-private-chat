'use client';
import { X } from './symbols';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Shield, AlertTriangle, Megaphone, Wrench, Wifi, WifiOff, RefreshCw } from 'lucide-react';

type StatusMode = 'online' | 'maintenance' | 'announcement' | 'restricted';

interface AppStatus {
  mode: StatusMode;
  title: string | null;
  message: string | null;
  updatedAt: number;
}

const modeConfig: Record<StatusMode, {
  icon: typeof Shield;
  gradient: string;
  bgPattern: string;
  defaultTitle: string;
  defaultMessage: string;
}> = {
  online: {
    icon: Wifi,
    gradient: 'from-purple-500/20 to-violet-500/20',
    bgPattern: 'radial-gradient(circle at 20% 50%, rgba(193, 111, 244, 0.1) 0%, transparent 50%), radial-gradient(circle at 80% 20%, rgba(161, 64, 221, 0.08) 0%, transparent 40%)',
    defaultTitle: 'All systems operational',
    defaultMessage: 'Everything is running smoothly.',
  },
  maintenance: {
    icon: Wrench,
    gradient: 'from-purple-500/20 to-pink-500/20',
    bgPattern: 'radial-gradient(circle at 30% 40%, rgba(193, 111, 244, 0.12) 0%, transparent 50%), radial-gradient(circle at 70% 70%, rgba(161, 64, 221, 0.1) 0%, transparent 40%)',
    defaultTitle: 'Under Maintenance',
    defaultMessage: "We're performing scheduled maintenance to improve your experience. We'll be back shortly.",
  },
  announcement: {
    icon: Megaphone,
    gradient: 'from-purple-500/20 to-violet-500/20',
    bgPattern: 'radial-gradient(circle at 25% 45%, rgba(193, 111, 244, 0.1) 0%, transparent 50%), radial-gradient(circle at 75% 55%, rgba(161, 64, 221, 0.08) 0%, transparent 40%)',
    defaultTitle: 'Important Announcement',
    defaultMessage: 'Please read this important message from the team.',
  },
  restricted: {
    icon: Shield,
    gradient: 'from-purple-500/20 to-rose-500/20',
    bgPattern: 'radial-gradient(circle at 35% 35%, rgba(193, 111, 244, 0.12) 0%, transparent 50%), radial-gradient(circle at 65% 65%, rgba(255, 147, 162, 0.1) 0%, transparent 40%)',
    defaultTitle: 'Service Unavailable',
    defaultMessage: 'Access is currently restricted. Please try again later.',
  },
};

export default function StatusGate() {
  const pathname = usePathname();
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Don't show on admin panel
  const isAdmin = pathname?.startsWith('/admin');

  useEffect(() => {
    if (isAdmin) return;

    const checkStatus = async () => {
      try {
        const res = await fetch('/api/status', { cache: 'no-store' });
        if (!res.ok) throw new Error('Status check failed');
        const data = await res.json();
        setStatus(data);
        setError(false);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    };

    checkStatus();
    const interval = setInterval(checkStatus, 60000); // Check every minute
    return () => clearInterval(interval);
  }, [isAdmin]);

  // Don't show on admin panel or while loading
  if (isAdmin || loading || !status || dismissed) return null;

  // If online mode, check if there's an announcement to show as a banner
  if (status.mode === 'online') {
    if (!status.title && !status.message) return null;
    return <AnnouncementBanner status={status} onDismiss={() => setDismissed(true)} />;
  }

  // For maintenance, announcement (without online mode), or restricted - show full overlay
  return <StatusOverlay status={status} onDismiss={() => setDismissed(true)} />;
}

function StatusOverlay({ status, onDismiss }: { status: AppStatus; onDismiss: () => void }) {
  const config = modeConfig[status.mode];
  const Icon = config.icon;

  return (
    <div className="status-gate-overlay" style={{ background: config.bgPattern }}>
      <div className="status-gate-card">
        <button className="status-gate-dismiss" onClick={onDismiss} aria-label="Dismiss">
          <X size={18} />
        </button>
        <div className={`status-gate-icon status-gate-icon-${status.mode}`}>
          <Icon size={48} strokeWidth={1.5} />
        </div>
        
        <h1 className="status-gate-title">
          {status.title || config.defaultTitle}
        </h1>
        
        <p className="status-gate-message">
          {status.message || config.defaultMessage}
        </p>

        {status.mode === 'maintenance' && (
          <div className="status-gate-pulse">
            <div className="status-gate-pulse-dot" />
            <span>Maintenance in progress</span>
          </div>
        )}

        {status.mode === 'restricted' && (
          <div className="status-gate-notice">
            <AlertTriangle size={16} />
            <span>Access temporarily restricted</span>
          </div>
        )}

        <div className="status-gate-actions">
          <button
            className="status-gate-dismiss-btn"
            onClick={onDismiss}
          >
            Continue anyway
          </button>
          <button
            className="status-gate-refresh"
            onClick={() => window.location.reload()}
          >
            <RefreshCw size={16} />
            Check again
          </button>
        </div>

        <div className="status-gate-footer">
          <span>bitchat</span>
          <span>·</span>
          <span>{new Date(status.updatedAt).toLocaleTimeString()}</span>
        </div>
      </div>

      <style jsx>{`
        .status-gate-overlay {
          position: fixed;
          inset: 0;
          z-index: 99999;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          background: #050307;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }

        .status-gate-card {
          max-width: 420px;
          width: 100%;
          text-align: center;
          padding: 48px 32px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 24px;
          backdrop-filter: blur(20px);
          position: relative;
        }

        .status-gate-dismiss {
          position: absolute;
          top: 16px;
          right: 16px;
          width: 32px;
          height: 32px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 50%;
          color: rgba(255, 255, 255, 0.5);
          cursor: pointer;
          transition: all 0.2s;
        }

        .status-gate-dismiss:hover {
          background: rgba(255, 255, 255, 0.12);
          color: white;
        }

        .status-gate-actions {
          display: flex;
          gap: 10px;
          justify-content: center;
          margin-bottom: 32px;
        }

        .status-gate-dismiss-btn {
          display: inline-flex;
          align-items: center;
          padding: 14px 24px;
          background: linear-gradient(135deg, #bf68f4, #983ad9);
          border: none;
          border-radius: 12px;
          color: white;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .status-gate-dismiss-btn:hover {
          opacity: 0.9;
          transform: translateY(-1px);
        }

        .status-gate-icon {
          width: 96px;
          height: 96px;
          margin: 0 auto 32px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.02));
          border: 1px solid rgba(255, 255, 255, 0.1);
        }

        .status-gate-icon-online {
          color: #c16ff4;
          box-shadow: 0 0 40px rgba(193, 111, 244, 0.2);
        }

        .status-gate-icon-maintenance {
          color: #a140dd;
          box-shadow: 0 0 40px rgba(161, 64, 221, 0.2);
        }

        .status-gate-icon-announcement {
          color: #bf68f4;
          box-shadow: 0 0 40px rgba(191, 104, 244, 0.2);
        }

        .status-gate-icon-restricted {
          color: #ff93a2;
          box-shadow: 0 0 40px rgba(255, 147, 162, 0.2);
        }

        .status-gate-title {
          font-size: 24px;
          font-weight: 600;
          color: #ffffff;
          margin: 0 0 16px;
          line-height: 1.3;
        }

        .status-gate-message {
          font-size: 15px;
          color: rgba(255, 255, 255, 0.6);
          margin: 0 0 32px;
          line-height: 1.6;
        }

        .status-gate-pulse {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          padding: 12px 20px;
          background: rgba(161, 64, 221, 0.15);
          border: 1px solid rgba(193, 111, 244, 0.3);
          border-radius: 100px;
          margin: 0 auto 24px;
          width: fit-content;
          color: #c16ff4;
          font-size: 13px;
          font-weight: 500;
        }

        .status-gate-pulse-dot {
          width: 8px;
          height: 8px;
          background: #c16ff4;
          border-radius: 50%;
          animation: pulse-glow 2s ease-in-out infinite;
        }

        @keyframes pulse-glow {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(0.8); }
        }

        .status-gate-notice {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 20px;
          background: rgba(255, 147, 162, 0.15);
          border: 1px solid rgba(255, 147, 162, 0.3);
          border-radius: 100px;
          margin: 0 auto 24px;
          width: fit-content;
          color: #ff93a2;
          font-size: 13px;
          font-weight: 500;
        }

        .status-gate-refresh {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 14px 28px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 12px;
          color: #ffffff;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .status-gate-refresh:hover {
          background: rgba(255, 255, 255, 0.12);
          border-color: rgba(255, 255, 255, 0.2);
          transform: translateY(-1px);
        }

        .status-gate-footer {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.3);
        }
      `}</style>
    </div>
  );
}

function AnnouncementBanner({ status, onDismiss }: { status: AppStatus; onDismiss: () => void }) {
  return (
    <div className="announcement-banner">
      <div className="announcement-banner-content">
        <Megaphone size={18} className="announcement-banner-icon" />
        <div className="announcement-banner-text">
          {status.title && <strong>{status.title}</strong>}
          {status.message && <p>{status.message}</p>}
        </div>
        <button className="announcement-banner-close" onClick={onDismiss} aria-label="Dismiss">
          <span>×</span>
        </button>
      </div>

      <style jsx>{`
        .announcement-banner {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          z-index: 9999;
          padding: 12px 16px;
          background: linear-gradient(135deg, rgba(191, 104, 244, 0.95), rgba(152, 58, 217, 0.95));
          backdrop-filter: blur(12px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          animation: slide-down 0.3s ease-out;
        }

        @keyframes slide-down {
          from { transform: translateY(-100%); }
          to { transform: translateY(0); }
        }

        .announcement-banner-content {
          max-width: 800px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .announcement-banner-icon {
          color: white;
          flex-shrink: 0;
        }

        .announcement-banner-text {
          flex: 1;
          color: white;
          font-size: 14px;
        }

        .announcement-banner-text strong {
          display: block;
          font-weight: 600;
          margin-bottom: 2px;
        }

        .announcement-banner-text p {
          margin: 0;
          opacity: 0.9;
          font-size: 13px;
        }

        .announcement-banner-close {
          flex-shrink: 0;
          width: 28px;
          height: 28px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(255, 255, 255, 0.15);
          border: none;
          border-radius: 50%;
          color: white;
          font-size: 20px;
          cursor: pointer;
          transition: background 0.2s;
        }

        .announcement-banner-close:hover {
          background: rgba(255, 255, 255, 0.25);
        }
      `}</style>
    </div>
  );
}
