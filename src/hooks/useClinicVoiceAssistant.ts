import { useCallback, useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../types/clinic';
import { CLINIC_STRINGS, getSpeechLocale } from '../i18n/clinicI18n';

export type ClinicVoiceIntent =
  | 'register'
  | 'login'
  | 'book'
  | 'check'
  | 'token'
  | 'help'
  | 'waiting'
  | 'pharmacy'
  | 'exit'
  | 'unknown';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/** Deterministic keyword intent matcher supporting English, Kannada, and Hindi phrases */
export function parseClinicIntent(text: string): ClinicVoiceIntent {
  const q = text.trim().toLowerCase();
  if (!q) return 'unknown';

  if (/(register|new patient|sign up|signup|ನೋಂದಣಿ|ಹೊಸ|पंजीकरण|नया|नए)/.test(q)) {
    return 'register';
  }
  if (/(login|sign in|signin|existing|already|ಲಾಗಿನ್|ಹಳೆಯ|लॉगिन|साइन इन|पुराने)/.test(q)) {
    return 'login';
  }
  if (/(book|appointment|slot|ಬುಕ್|ಅಪಾಯಿಂಟ್|बुक|अपॉइंटमेंट)/.test(q)) {
    return 'book';
  }
  if (/(token|sc-|ಟೋಕನ್|टोकन)/.test(q)) {
    return 'token';
  }
  if (/(check|status|verify|ಪರಿಶೀಲ|ಸ್ಥಿತಿ|जांच|स्थिति|चेक)/.test(q)) {
    return 'check';
  }
  if (/(waiting|wait|seat|sit|ನಿರೀಕ್ಷ|ಕುಳಿತ|प्रतीक्षा|बैठ)/.test(q)) {
    return 'waiting';
  }
  if (/(pharmacy|medicine|tablet|syrup|rx|prescription|ಫಾರ್ಮಸಿ|ಔಷಧಿ|फ़ार्मेसी|दवाई|दवा|पर्चा)/.test(q)) {
    return 'pharmacy';
  }
  if (/(exit|leave|bye|goodbye|finish|ನಿರ್ಗಮ|ಮುಗಿಸಿ|बाहर|निकास|समाप्त|धन्यवाद)/.test(q)) {
    return 'exit';
  }
  if (/(help|assist|support|ಸಹಾಯ|मदद|सहायता)/.test(q)) {
    return 'help';
  }
  return 'unknown';
}

export interface UseClinicVoiceAssistantOptions {
  language: LanguageCode;
  onUserTranscript?: (text: string, intent: ClinicVoiceIntent) => void;
}

export function useClinicVoiceAssistant({
  language,
  onUserTranscript,
}: UseClinicVoiceAssistantOptions) {
  const [sttSupported] = useState(() => Boolean(getRecognitionCtor()));
  const [ttsSupported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSpoken, setLastSpoken] = useState('');
  const [transcript, setTranscript] = useState('');

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onUserTranscript);
  const mutedRef = useRef(muted);
  const languageRef = useRef(language);

  useEffect(() => {
    onTranscriptRef.current = onUserTranscript;
  }, [onUserTranscript]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const stopListening = useCallback(() => {
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // Ignore already-stopped recognition instance
      }
    }
    setListening(false);
  }, []);

  const speak = useCallback(
    (text: string, overrideLang?: LanguageCode) => {
      const clean = text.trim();
      if (!clean) return;
      setLastSpoken(clean);
      setError(null);

      if (!ttsSupported || mutedRef.current) {
        setSpeaking(false);
        return;
      }

      // Cancel any ongoing speech so audio NEVER overlaps
      window.speechSynthesis.cancel();

      const targetLang = overrideLang ?? languageRef.current;
      const locale = getSpeechLocale(targetLang);
      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = locale;
      utter.rate = targetLang === 'en' ? 0.98 : 0.94;
      utter.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const langPrefix = targetLang.toLowerCase();
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      if (matchedVoice) {
        utter.voice = matchedVoice;
      }

      utter.onstart = () => setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);

      try {
        window.speechSynthesis.speak(utter);
      } catch {
        setSpeaking(false);
      }
    },
    [ttsSupported]
  );

  const replayLast = useCallback(() => {
    if (!lastSpoken) return;
    if (mutedRef.current) {
      setMuted(false);
      mutedRef.current = false;
    }
    speak(lastSpoken);
  }, [lastSpoken, speak]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      if (next) stopSpeaking();
      return next;
    });
  }, [stopSpeaking]);

  const startListening = useCallback(() => {
    const t = CLINIC_STRINGS[languageRef.current].voice;
    setError(null);
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setError(t.sttUnsupported);
      return;
    }

    // Never talk over the user
    stopSpeaking();

    if (recRef.current) {
      try {
        recRef.current.abort();
      } catch {
        // Ignore
      }
    }

    const rec = new Ctor();
    rec.lang = getSpeechLocale(languageRef.current);
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    rec.onresult = (ev) => {
      const res = ev.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (!res) {
        setError(t.noSpeech);
        return;
      }
      setTranscript(res);
      onTranscriptRef.current?.(res, parseClinicIntent(res));
    };

    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setError(t.micDenied);
      } else if (ev.error === 'no-speech') {
        setError(t.noSpeech);
      } else if (ev.error === 'language-not-supported') {
        setError(`${t.sttUnsupported} (${t.knPackNote})`);
      } else {
        setError(t.noSpeech);
      }
    };

    rec.onend = () => {
      setListening(false);
    };

    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      setError(t.sttUnsupported);
    }
  }, [stopSpeaking]);

  // Clean up recognition & synthesis on unmount
  useEffect(() => {
    return () => {
      if (recRef.current) {
        try {
          recRef.current.abort();
        } catch {
          // Ignore
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    sttSupported,
    ttsSupported,
    listening,
    speaking,
    muted,
    error,
    transcript,
    lastSpoken,
    speak,
    stopSpeaking,
    replayLast,
    toggleMute,
    startListening,
    stopListening,
    clearError: () => setError(null),
  };
}
