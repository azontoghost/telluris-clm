import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: {
  title: string;
  items: { keys: string[]; desc: string }[];
}[] = [
  {
    title: 'Global Command & Navigation',
    items: [
      { keys: ['⌘ / Ctrl', 'K'], desc: 'Open Quick Command Palette (jump to sites, models & tools)' },
      { keys: ['?'], desc: 'Toggle this Keyboard Shortcuts Cheat Sheet' },
      { keys: ['Esc'], desc: 'Close active modal, dropdown menu, or slide-over drawer' },
    ],
  },
  {
    title: 'Scenario History & Audit Ergonomics',
    items: [
      { keys: ['⌘ / Ctrl', 'Z'], desc: 'Undo last site, jurisdiction, module, or preset switch' },
      { keys: ['⌘ / Ctrl', '⇧', 'Z'], desc: 'Redo previously undone workbench state' },
      { keys: ['Ctrl', 'Y'], desc: 'Redo workbench state (Windows / Linux)' },
    ],
  },
  {
    title: 'Module Interactions & Accessibility',
    items: [
      { keys: ['←', '→'], desc: 'Adjust focused parameter slider or navigate briefing deck slides' },
      { keys: ['Tab'], desc: 'Move keyboard focus cleanly across pillars, sliders, and tables' },
      { keys: ['Enter'], desc: 'Activate focused module pill, export button, or sign-off check' },
    ],
  },
];

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="keyboard-shortcuts-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[#faf8f4] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded-md shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#f4f1ea] dark:bg-[#1a1a1a] border-b border-[#cfc8bc] dark:border-[#2c2c2c] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#9f1d35] dark:text-[#f87171]" />
            <h2
              id="keyboard-shortcuts-title"
              className="text-sm font-bold text-[#18181b] dark:text-[#f3f1ec]"
            >
              Keyboard Shortcuts &amp; Power-User Controls
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#524d46] dark:text-[#a8a298] hover:bg-[#e5dfd4] dark:hover:bg-[#2a2a2a]"
            aria-label="Close shortcuts cheat sheet"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#645f57] dark:text-[#9c968d]">
                {group.title}
              </div>
              <div className="divide-y divide-[#e5dfd4] dark:divide-[#242424] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded bg-white dark:bg-[#18181b]">
                {group.items.map((item) => (
                  <div
                    key={item.desc}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-4 text-xs"
                  >
                    <span className="text-[#27272a] dark:text-[#d4d0c8]">{item.desc}</span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-1.5 py-0.5 text-[11px] font-mono font-semibold rounded border border-[#cfc8bc] dark:border-[#3a3a3a] bg-[#f4f1ea] dark:bg-[#242424] text-[#18181b] dark:text-[#f3f1ec]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
