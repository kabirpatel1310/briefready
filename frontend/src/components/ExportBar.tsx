import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Link2,
  Printer,
} from 'lucide-react';
import { copyTextToClipboard, formatBriefForCopy } from '../utils/briefFormatter';
import { buildShareUrl, SHARE_WARNING_TEXT } from '../utils/shareLink';
import type { ClientQuestion, ProjectBriefData } from '../types/brief';

interface ExportBarProps {
  brief: ProjectBriefData;
  questions: ClientQuestion[];
  checkedItems: Record<string, boolean>;
  customDeliverables: string[];
}

function toSafeFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'project-brief'}.md`;
}

export function ExportBar({
  brief,
  questions,
  checkedItems,
  customDeliverables,
}: ExportBarProps) {
  const [feedback, setFeedback] = useState<{
    action: 'copy' | 'download' | 'share';
    label: string;
  } | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const flashFeedback = (action: 'copy' | 'download' | 'share', label: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setFeedback({ action, label });
    timerRef.current = window.setTimeout(() => {
      setFeedback(null);
      timerRef.current = null;
    }, 2000);
  };

  const getMarkdown = () =>
    formatBriefForCopy(brief, questions, {
      checkedItems,
      customDeliverables,
    });

  const handleCopyMarkdown = async () => {
    const ok = await copyTextToClipboard(getMarkdown());
    if (ok) flashFeedback('copy', 'Copied');
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([getMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = toSafeFilename(brief.title);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    flashFeedback('download', 'Downloaded');
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyShareLink = async () => {
    const shareUrl = buildShareUrl(brief);
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) flashFeedback('share', 'Copied');
  };

  return (
    <div
      data-testid="export-bar"
      className="print-hidden rounded-md bg-confirmed-container/30 border border-confirmed/45 p-4 sm:p-5 flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-primary text-on-primary font-label text-label-md font-semibold hover:opacity-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {feedback?.action === 'copy' ? (
              <Check className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Copy className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{feedback?.action === 'copy' ? 'Copied' : 'Copy Markdown'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-surface-container-high border border-outline hover:border-primary/70 text-on-surface font-label text-label-md font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {feedback?.action === 'download' ? (
              <Check className="w-4 h-4 text-confirmed" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{feedback?.action === 'download' ? 'Downloaded' : 'Download .md'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-surface-container-high border border-outline hover:border-primary/70 text-on-surface font-label text-label-md font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Print to PDF</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-surface-container-high border border-outline hover:border-secondary/70 text-on-surface font-label text-label-md font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            {feedback?.action === 'share' ? (
              <Check className="w-4 h-4 text-confirmed" aria-hidden="true" />
            ) : (
              <Link2 className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{feedback?.action === 'share' ? 'Copied' : 'Copy Share Link'}</span>
          </button>
        </div>

        <span
          aria-live="polite"
          role="status"
          className="font-mono text-mono-sm font-semibold text-confirmed min-h-[1.25rem]"
        >
          {feedback ? feedback.label : ''}
        </span>
      </div>

      <p className="inline-flex items-start gap-2 font-body text-body-sm text-on-surface-variant">
        <AlertTriangle className="w-4 h-4 text-unclear shrink-0 mt-0.5" aria-hidden="true" />
        <span>{SHARE_WARNING_TEXT}</span>
      </p>
    </div>
  );
}
