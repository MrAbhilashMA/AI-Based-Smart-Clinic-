import React, { useState } from 'react';
import {
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { LanguageCode } from '../../types/clinic';
import { CLINIC_STRINGS } from '../../i18n/clinicI18n';

export interface ConversationMessage {
  id: string;
  sender: 'staff' | 'user';
  speakerName: string;
  text: string;
}

interface ConversationPanelProps {
  language: LanguageCode;
  speakerLabel: string;
  messages: ConversationMessage[];
  listening: boolean;
  speaking: boolean;
  muted: boolean;
  sttSupported: boolean;
  error: string | null;
  onStartListening: () => void;
  onStopListening: () => void;
  onStopSpeaking: () => void;
  onReplayLast: () => void;
  onToggleMute: () => void;
  onSubmitText: (text: string) => void;
  onClearError: () => void;
}

/**
 * Area B of the coordinated 3-area clinic layout:
 * Voice & Conversation Panel with solid opaque surface (ZERO backdrop-filter over WebGL).
 */
export function ConversationPanel({
  language,
  speakerLabel,
  messages,
  listening,
  speaking,
  muted,
  sttSupported,
  error,
  onStartListening,
  onStopListening,
  onStopSpeaking,
  onReplayLast,
  onToggleMute,
  onSubmitText,
  onClearError,
}: ConversationPanelProps) {
  const t = CLINIC_STRINGS[language].voice;
  const [draft, setDraft] = useState('');

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onClearError();
    onSubmitText(cleaned);
    setDraft('');
  };

  return (
    <aside
      aria-label={t.assistantLabel}
      className="fixed bottom-4 left-3 right-3 sm:right-auto sm:w-[min(410px,42vw)] z-30 rounded-2xl bg-[#0F1F38]/94 text-white border border-white/15 shadow-2xl flex flex-col max-h-[42vh]"
    >
      {/* Speaker header + audio controls */}
      <div className="px-4 py-2.5 border-b border-white/12 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7FE0D8] truncate">
            {speakerLabel}
          </p>
          <p className="text-[11px] text-white/70 truncate">
            {listening ? t.listening : speaking ? t.speaking : t.assistantLabel}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onReplayLast}
            title={t.replay}
            aria-label={t.replay}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          {speaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              title={t.stopSpeaking}
              aria-label={t.stopSpeaking}
              className="p-1.5 rounded-lg bg-amber-500/85 hover:bg-amber-500 text-white cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? t.unmuteVoice : t.muteVoice}
            aria-label={muted ? t.unmuteVoice : t.muteVoice}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-amber-300" /> : <Volume2 className="w-3.5 h-3.5 text-[#7FE0D8]" />}
          </button>
        </div>
      </div>

      {/* Scrollable transcript */}
      <div className="px-4 py-2.5 space-y-2 overflow-y-auto text-xs leading-relaxed">
        {messages.slice(-4).map((msg) => (
          <div
            key={msg.id}
            className={
              msg.sender === 'staff'
                ? 'bg-white/10 rounded-xl px-3 py-2 text-white/95'
                : 'bg-[#0D7A75] rounded-xl px-3 py-2 text-white ml-6'
            }
          >
            <p className="text-[10px] font-semibold uppercase tracking-wide text-white/65 mb-0.5">
              {msg.sender === 'staff' ? msg.speakerName : t.youSaid}
            </p>
            <p>{msg.text}</p>
          </div>
        ))}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-amber-900/75 border border-amber-400/40 px-3 py-2 text-[11px] text-amber-100"
          >
            {error}
          </div>
        )}

        {!sttSupported && !error && (
          <p className="text-[11px] text-white/60">{t.sttUnsupported}</p>
        )}
      </div>

      {/* Mic + text input fallback */}
      <form
        onSubmit={handleSend}
        className="px-3 py-2.5 border-t border-white/12 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={listening ? onStopListening : onStartListening}
          aria-label={listening ? t.stopListening : t.speak}
          className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer min-h-[38px] ${
            listening
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-[#0D7A75] hover:bg-[#095E5A] text-white'
          }`}
        >
          {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{listening ? t.stopListening : t.speak}</span>
        </button>

        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t.typePlaceholder}
          className="min-w-0 flex-1 h-[38px] px-3 rounded-xl bg-white/12 border border-white/20 text-xs text-white placeholder:text-white/55 focus:outline-none focus:border-[#7FE0D8]"
        />

        <button
          type="submit"
          aria-label={t.send}
          className="shrink-0 p-2.5 rounded-xl bg-white text-[#0F1F38] hover:bg-[#EDF7F6] cursor-pointer min-h-[38px]"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
}
