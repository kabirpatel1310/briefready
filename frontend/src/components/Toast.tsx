import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertCircle } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'error';
}

interface ToastProps {
  message: ToastMessage | null;
}

export function Toast({ message }: ToastProps) {
  return (
    <div
      className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4"
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence>
        {message && (
          <motion.div
            key={message.id}
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            role="status"
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-md border backdrop-blur-xl shadow-2xl font-label text-label-lg ${
              message.tone === 'error'
                ? 'bg-missing-container/95 border-missing/60 text-on-missing-container'
                : 'bg-surface-container-high/95 border-primary/50 text-on-surface card-illuminated-confirmed'
            }`}
          >
            {message.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 text-missing shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            )}
            <span>{message.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
