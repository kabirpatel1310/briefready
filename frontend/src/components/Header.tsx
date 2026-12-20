import { ShieldCheck, Sparkles } from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { AppView } from '../types/brief';

interface HeaderProps {
  activeView: AppView;
  hasAnalysis: boolean;
  reduceMotion: boolean;
  onToggleReduceMotion: () => void;
  onNavigate: (view: AppView) => void;
  onStartBrief: () => void;
}

export function Header({
  activeView,
  hasAnalysis,
  reduceMotion,
  onToggleReduceMotion,
  onNavigate,
  onStartBrief,
}: HeaderProps) {
  const navItems: { id: AppView; label: string }[] = [
    { id: 'composer', label: 'Request Input' },
    { id: 'workspace', label: 'Analysis Workspace' },
    { id: 'states', label: 'Interaction States' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-outline/80 bg-surface/80 backdrop-blur-xl">
      <div className="max-w-[1360px] mx-auto px-gutter-md md:px-page-margin h-16 flex items-center justify-between gap-gutter-md">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate('composer')}
          className="flex items-center gap-2.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0 cursor-pointer text-left"
        >
          <BrandMark size={28} />
          <div className="flex flex-col leading-none">
            <span className="font-headline text-headline-sm font-semibold text-on-surface tracking-tight">
              BriefReady
            </span>
            <span className="font-label text-[10px] tracking-[0.04em] text-on-surface-variant hidden sm:inline mt-0.5">
              Clarify before you build.
            </span>
          </div>
        </button>

        {/* Desktop Primary Nav */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-gutter-xl">
          {navItems.map((item) => {
            const isCurrent =
              activeView === item.id ||
              (activeView === 'processing' && item.id === 'workspace');
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={`relative font-label text-label-lg py-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm ${
                  isCurrent
                    ? 'text-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'workspace' && hasAnalysis && !isCurrent && (
                  <span
                    className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-primary align-middle"
                    aria-hidden="true"
                  />
                )}
                {isCurrent && (
                  <span
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-primary"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Privacy pill + Reduce motion toggle + Primary Action */}
        <div className="flex items-center gap-2 sm:gap-gutter-md shrink-0">
          <div className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface-container border border-outline/90 text-on-surface-variant">
            <ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
            <span className="font-mono text-[11px] leading-none">Session-only</span>
          </div>
          <button
            type="button"
            aria-pressed={reduceMotion}
            aria-label="Reduce motion"
            onClick={onToggleReduceMotion}
            className={`inline-flex items-center justify-center gap-1.5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 px-2.5 py-1.5 rounded-[8px] border font-label text-label-md font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0 ${
              reduceMotion
                ? 'bg-confirmed-container border-confirmed/50 text-on-confirmed-container'
                : 'bg-surface-container border-outline text-on-surface-variant hover:text-on-surface hover:border-primary/60'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Reduce motion</span>
          </button>
          <button
            type="button"
            onClick={onStartBrief}
            className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-[8px] bg-surface-container-high text-on-surface border border-outline hover:border-primary/70 hover:text-primary font-label text-label-md sm:text-label-lg font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
          >
            {activeView === 'workspace' ? 'New Request' : 'Start Brief'}
          </button>
        </div>
      </div>

      {/* Compact Mobile Nav Strip */}
      <nav
        aria-label="Primary mobile"
        className="flex md:hidden items-center gap-1 px-gutter-md pb-2 overflow-x-auto"
      >
        {navItems.map((item) => {
          const isCurrent =
            activeView === item.id ||
            (activeView === 'processing' && item.id === 'workspace');
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isCurrent ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
              className={`px-2 sm:px-2.5 py-1.5 rounded-sm font-label text-[11px] sm:text-label-md whitespace-nowrap transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-confirmed-container text-primary border border-primary/40'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
