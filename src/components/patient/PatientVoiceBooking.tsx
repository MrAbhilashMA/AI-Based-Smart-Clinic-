import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Edit3,
  Mic,
  MicOff,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { DEPARTMENTS } from '../../data/seedData';
import {
  CONFIRM_KEYWORDS,
  NO_PREFERENCE_KEYWORDS,
  VOICE_LOCALES,
  extractDigitsFromTranscript,
  formatPhoneDigitByDigit,
  matchDepartmentFromTranscript,
} from '../../data/voiceTranslations';
import { apiClient, ApiAppointment } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { getTodayISO } from '../../utils/bookingSlots';
import type { Department, Doctor, LanguageCode } from '../../types/clinic';

type VoiceStep = 'name' | 'phone' | 'department' | 'doctor' | 'confirm' | 'booked';
const STEP_ORDER: VoiceStep[] = ['name', 'phone', 'department', 'doctor', 'confirm', 'booked'];

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface PatientVoiceBookingProps {
  doctors: Doctor[];
  defaultName: string;
  defaultPhone: string;
  onBooked: (booking: ApiAppointment) => void;
  onViewToken?: (booking: ApiAppointment) => void;
}

export function PatientVoiceBooking({
  doctors,
  defaultName,
  defaultPhone,
  onBooked,
  onViewToken,
}: PatientVoiceBookingProps) {
  const { pushToast } = useAuth();

  const [language, setLanguage] = useState<LanguageCode>('en');
  const [step, setStep] = useState<VoiceStep>('name');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [transcript, setTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasLangVoice, setHasLangVoice] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [patientName, setPatientName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone.replace(/\D/g, '').slice(0, 10));
  const [department, setDepartment] = useState<Department>('General Medicine');
  const [preferredDoctorId, setPreferredDoctorId] = useState('');
  const [createdBooking, setCreatedBooking] = useState<ApiAppointment | null>(null);
  const [manualInput, setManualInput] = useState(defaultName);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const speechSupported = useMemo(() => getSpeechRecognitionCtor() !== null, []);
  const synthSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const locale = VOICE_LOCALES[language];

  useEffect(() => {
    if (!patientName && defaultName) {
      setPatientName(defaultName);
      if (step === 'name') setManualInput(defaultName);
    }
    if (!phone && defaultPhone) {
      const cleaned = defaultPhone.replace(/\D/g, '').slice(0, 10);
      setPhone(cleaned);
      if (step === 'phone') setManualInput(cleaned);
    }
  }, [defaultName, defaultPhone, patientName, phone, step]);

  const selectedDoctorName = useMemo(() => {
    if (!preferredDoctorId) return locale.labels.noPreference;
    return doctors.find((d) => d.id === preferredDoctorId)?.name ?? locale.labels.noPreference;
  }, [preferredDoctorId, doctors, locale]);

  useEffect(() => {
    if (!synthSupported) {
      setHasLangVoice(false);
      return;
    }
    const check = () => {
      const voices = window.speechSynthesis.getVoices();
      const prefix = language === 'kn' ? 'kn' : language === 'hi' ? 'hi' : 'en';
      setHasLangVoice(voices.some((v) => v.lang.toLowerCase().startsWith(prefix)));
    };
    check();
    window.speechSynthesis.addEventListener?.('voiceschanged', check);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', check);
  }, [language, synthSupported]);

  const stopSpeaking = useCallback(() => {
    if (synthSupported) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [synthSupported]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  useEffect(() => {
    if (step === 'name') setManualInput(patientName);
    else if (step === 'phone') setManualInput(phone);
    else setManualInput('');
  }, [step, patientName, phone]);

  const currentPromptText = useMemo(() => {
    switch (step) {
      case 'name':
        return locale.prompts.askName;
      case 'phone':
        return locale.prompts.askPhone;
      case 'department':
        return locale.prompts.askDepartment;
      case 'doctor':
        return locale.prompts.askDoctor;
      case 'confirm':
        return locale.prompts.confirmSummary({
          name: patientName || '—',
          phoneSpaced: formatPhoneDigitByDigit(phone),
          department,
          doctorName: selectedDoctorName,
        });
      case 'booked':
        return createdBooking ? locale.prompts.bookedSuccess(createdBooking.tokenNumber) : '';
    }
  }, [step, locale, patientName, phone, department, selectedDoctorName, createdBooking]);

  const speakPrompt = useCallback(
    (text: string) => {
      if (!speechEnabled || !synthSupported || !text) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = locale.bcp47;
        utter.rate = 0.95;
        const voices = window.speechSynthesis.getVoices();
        const prefix = language === 'kn' ? 'kn' : language === 'hi' ? 'hi' : 'en';
        const match =
          voices.find((v) => v.lang.toLowerCase() === locale.bcp47.toLowerCase()) ??
          voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
        if (match) utter.voice = match;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [speechEnabled, synthSupported, locale.bcp47, language]
  );

  const handleConfirmBooking = useCallback(async () => {
    stopListening();
    if (patientName.trim().length < 2) {
      setErrorMsg('Please provide a valid patient name.');
      setStep('name');
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      setErrorMsg('Please provide a valid 10-digit mobile number.');
      setStep('phone');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.createPatientBooking({
        patientName: patientName.trim(),
        phone,
        department,
        language,
        preferredDoctorId: preferredDoctorId || null,
        preferredDate: getTodayISO(),
        timeSlot: 'Voice Queue',
        source: 'voice',
      });
      setCreatedBooking(res.booking);
      setStep('booked');
      speakPrompt(locale.prompts.bookedSuccess(res.booking.tokenNumber));
      pushToast({
        type: 'success',
        title: `Token ${res.booking.tokenNumber} created`,
        message: 'Status: Pending Verification until the clinic desk verifies your request.',
      });
      onBooked(res.booking);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit voice booking.');
    } finally {
      setSubmitting(false);
    }
  }, [
    stopListening,
    patientName,
    phone,
    department,
    language,
    preferredDoctorId,
    speakPrompt,
    locale,
    pushToast,
    onBooked,
  ]);

  const processTranscript = useCallback(
    (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned) {
        setErrorMsg(locale.errors.noSpeech);
        return;
      }
      setErrorMsg(null);

      if (step === 'name') {
        const cleanName = cleaned.replace(/[.,!?]/g, '').trim();
        if (cleanName.length < 2) {
          setErrorMsg(locale.prompts.didNotUnderstand);
          return;
        }
        setPatientName(cleanName);
        setStep('phone');
        speakPrompt(locale.prompts.askPhone);
        return;
      }

      if (step === 'phone') {
        const digits = extractDigitsFromTranscript(cleaned);
        if (digits.length !== 10) {
          setManualInput(digits);
          setErrorMsg(
            `Heard ${digits.length} digit(s). Please speak or type a complete 10-digit number.`
          );
          return;
        }
        setPhone(digits);
        setStep('department');
        speakPrompt(locale.prompts.askDepartment);
        return;
      }

      if (step === 'department') {
        const matched = matchDepartmentFromTranscript(cleaned);
        if (!matched) {
          setErrorMsg(`Could not match a department from "${cleaned}". Tap a button below or retry.`);
          return;
        }
        setDepartment(matched);
        setPreferredDoctorId('');
        setStep('doctor');
        speakPrompt(locale.prompts.askDoctor);
        return;
      }

      if (step === 'doctor') {
        const lower = cleaned.toLowerCase();
        if (NO_PREFERENCE_KEYWORDS.some((kw) => lower.includes(kw))) {
          setPreferredDoctorId('');
          setStep('confirm');
          speakPrompt(
            locale.prompts.confirmSummary({
              name: patientName,
              phoneSpaced: formatPhoneDigitByDigit(phone),
              department,
              doctorName: locale.labels.noPreference,
            })
          );
          return;
        }
        const deptPool = doctors.filter((d) => d.department === department);
        const searchList = [...deptPool, ...doctors.filter((d) => d.department !== department)];
        const matchedDoc = searchList.find(
          (d) =>
            lower.includes(d.name.toLowerCase().replace('dr. ', '')) ||
            d.name
              .toLowerCase()
              .split(' ')
              .some((part) => part.length > 3 && lower.includes(part))
        );
        if (matchedDoc) {
          setPreferredDoctorId(matchedDoc.id);
          setDepartment(matchedDoc.department);
          setStep('confirm');
          speakPrompt(
            locale.prompts.confirmSummary({
              name: patientName,
              phoneSpaced: formatPhoneDigitByDigit(phone),
              department: matchedDoc.department,
              doctorName: matchedDoc.name,
            })
          );
          return;
        }
        setErrorMsg(`Could not match a doctor from "${cleaned}". Pick a doctor card below or skip.`);
        return;
      }

      if (step === 'confirm') {
        if (CONFIRM_KEYWORDS.some((kw) => cleaned.toLowerCase().includes(kw))) {
          void handleConfirmBooking();
        } else {
          setErrorMsg('Say "confirm" or press Confirm & Create Token below to submit.');
        }
      }
    },
    [step, locale, doctors, patientName, phone, department, speakPrompt, handleConfirmBooking]
  );

  const handleListen = () => {
    setErrorMsg(null);
    setTranscript('');
    stopSpeaking();

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg(locale.errors.unsupportedBrowser);
      return;
    }
    if (isListening) {
      stopListening();
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = locale.bcp47;
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let latest = '';

      rec.onstart = () => setIsListening(true);
      rec.onresult = (event) => {
        let text = '';
        for (let i = 0; i < event.results.length; i++) {
          text += event.results[i][0]?.transcript ?? '';
        }
        setTranscript(text);
        latest = text;
      };
      rec.onerror = (event) => {
        setIsListening(false);
        recognitionRef.current = null;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMsg(locale.errors.permissionDenied);
        } else if (event.error === 'no-speech') {
          setErrorMsg(locale.errors.noSpeech);
        } else if (event.error === 'network') {
          setErrorMsg(locale.errors.networkError);
        } else if (event.error === 'language-not-supported') {
          setErrorMsg(locale.errors.languageUnavailable);
        } else if (event.error !== 'aborted') {
          setErrorMsg(locale.errors.genericError);
        }
      };
      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        if (latest.trim()) processTranscript(latest);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsListening(false);
      setErrorMsg(locale.errors.genericError);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (step === 'name') {
      if (manualInput.trim().length < 2) {
        setErrorMsg('Enter at least 2 characters for the patient name.');
        return;
      }
      setPatientName(manualInput.trim());
      setStep('phone');
      speakPrompt(locale.prompts.askPhone);
    } else if (step === 'phone') {
      const digits = manualInput.replace(/\D/g, '');
      if (!/^\d{10}$/.test(digits)) {
        setErrorMsg('Enter a valid 10-digit mobile number.');
        return;
      }
      setPhone(digits);
      setStep('department');
      speakPrompt(locale.prompts.askDepartment);
    }
  };

  const resetFlow = () => {
    stopListening();
    stopSpeaking();
    setStep('name');
    setPatientName(defaultName);
    setPhone(defaultPhone.replace(/\D/g, '').slice(0, 10));
    setDepartment('General Medicine');
    setPreferredDoctorId('');
    setCreatedBooking(null);
    setTranscript('');
    setErrorMsg(null);
  };

  const deptDoctors = doctors.filter((d) => d.department === department);
  const currentIdx = STEP_ORDER.indexOf(step);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#E9EEF4] rounded-lg" role="group" aria-label="Voice language">
          {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                stopListening();
                stopSpeaking();
                setLanguage(code);
                setErrorMsg(null);
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer min-h-[38px] ${
                language === code ? 'bg-white text-[#0F1F38] shadow-sm' : 'text-[#52637A]'
              }`}
            >
              {VOICE_LOCALES[code].nativeLabel}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (speechEnabled) stopSpeaking();
            setSpeechEnabled((s) => !s);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E2E8F0] rounded-lg text-[#293E5C] cursor-pointer min-h-[38px]"
        >
          <Volume2 className="w-4 h-4 text-[#0D7A75]" />
          <span>{speechEnabled ? 'Spoken Prompts On' : 'Muted'}</span>
        </button>
      </div>

      {(!speechSupported || hasLangVoice === false) && (
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p>
            {!speechSupported ? locale.errors.unsupportedBrowser : locale.errors.languageUnavailable}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0D7A75]">
                {locale.nativeLabel} Prompt {isSpeaking ? '· Speaking…' : ''}
              </p>
              <button
                type="button"
                onClick={() => speakPrompt(currentPromptText)}
                disabled={!synthSupported}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md cursor-pointer disabled:opacity-50"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#0D7A75]" />
                <span>{locale.labels.repeatPrompt}</span>
              </button>
            </div>
            <p className="text-base font-medium text-[#0F1F38] leading-relaxed">
              {currentPromptText}
            </p>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step === 'booked' && createdBooking ? (
            <div className="py-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
              <p className="font-mono text-4xl font-bold text-[#0F1F38] tabular-nums">
                {createdBooking.tokenNumber}
              </p>
              <p className="text-sm text-[#52637A] max-w-md mx-auto">
                Voice booking submitted with status <strong>Pending Verification</strong>. It will
                enter the doctor’s queue once verified by the clinic front desk.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {onViewToken && (
                  <button
                    type="button"
                    onClick={() => onViewToken(createdBooking)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#0D7A75] hover:bg-[#095E5A] text-white rounded-lg cursor-pointer min-h-[44px]"
                  >
                    <span>View My Token</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetFlow}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#F5F7FA] hover:bg-[#E9EEF4] text-[#0F1F38] rounded-lg cursor-pointer min-h-[44px]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{locale.labels.startOver}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center gap-3 py-2">
                <div className="relative flex items-center justify-center">
                  {isListening && (
                    <span className="absolute w-24 h-24 rounded-full bg-[#0D7A75]/35 animate-mic-ring" />
                  )}
                  <button
                    type="button"
                    onClick={handleListen}
                    aria-pressed={isListening}
                    aria-label={isListening ? locale.labels.stopListening : locale.labels.tapToSpeak}
                    className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center shadow-md cursor-pointer transition-transform active:scale-95 ${
                      isListening ? 'bg-red-700 text-white' : 'bg-[#0D7A75] hover:bg-[#095E5A] text-white'
                    }`}
                  >
                    {isListening ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
                  </button>
                </div>
                <p className="text-sm font-semibold text-[#0F1F38]">
                  {isListening ? locale.labels.listening : locale.labels.tapToSpeak}
                </p>
                {transcript && (
                  <p className="text-xs text-[#095E5A] bg-[#EDF7F6] px-3 py-1.5 rounded-md">
                    Transcript: “{transcript}”
                  </p>
                )}
              </div>

              <div className="pt-5 border-t border-[#E2E8F0] space-y-3">
                <p className="text-xs font-semibold text-[#52637A]">
                  {locale.labels.manualFallbackTitle}
                </p>

                {step === 'name' && (
                  <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={manualInput}
                      onChange={(e) => setManualInput(e.target.value)}
                      placeholder="Patient full name"
                      className="flex-1 h-12 px-4 text-sm border border-[#CBD5E1] rounded-lg focus:border-[#0D7A75] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-2 px-6 h-12 text-sm font-medium text-white bg-[#0F1F38] rounded-lg cursor-pointer"
                    >
                      <span>{locale.labels.continueBtn}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                )}

                {step === 'phone' && (
                  <form onSubmit={handleManualSubmit} className="space-y-2">
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={manualInput}
                        onChange={(e) => setManualInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="10-digit mobile number"
                        className="flex-1 h-12 px-4 text-sm font-mono border border-[#CBD5E1] rounded-lg focus:border-[#0D7A75] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center justify-center gap-2 px-6 h-12 text-sm font-medium text-white bg-[#0F1F38] rounded-lg cursor-pointer"
                      >
                        <span>{locale.labels.continueBtn}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                    {manualInput && (
                      <p className="text-xs text-[#52637A]">
                        Digits: <span className="font-mono font-semibold text-[#0F1F38]">{formatPhoneDigitByDigit(manualInput)}</span> ({manualInput.length}/10)
                      </p>
                    )}
                  </form>
                )}

                {step === 'department' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {DEPARTMENTS.map((dept) => (
                      <button
                        key={dept}
                        type="button"
                        onClick={() => {
                          setDepartment(dept);
                          setPreferredDoctorId('');
                          setStep('doctor');
                          speakPrompt(locale.prompts.askDoctor);
                        }}
                        className="p-4 text-left rounded-lg border border-[#CBD5E1] hover:border-[#0D7A75] text-sm font-medium cursor-pointer min-h-[48px]"
                      >
                        {dept}
                      </button>
                    ))}
                  </div>
                )}

                {step === 'doctor' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {deptDoctors.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => {
                            setPreferredDoctorId(doc.id);
                            setStep('confirm');
                            speakPrompt(
                              locale.prompts.confirmSummary({
                                name: patientName,
                                phoneSpaced: formatPhoneDigitByDigit(phone),
                                department,
                                doctorName: doc.name,
                              })
                            );
                          }}
                          className="p-3.5 text-left rounded-lg border border-[#CBD5E1] hover:border-[#0D7A75] cursor-pointer"
                        >
                          <p className="text-sm font-semibold text-[#0F1F38]">{doc.name}</p>
                          <p className="text-xs text-[#52637A]">
                            {doc.room} · {doc.available ? 'Available' : 'Unavailable'}
                          </p>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPreferredDoctorId('');
                        setStep('confirm');
                        speakPrompt(
                          locale.prompts.confirmSummary({
                            name: patientName,
                            phoneSpaced: formatPhoneDigitByDigit(phone),
                            department,
                            doctorName: locale.labels.noPreference,
                          })
                        );
                      }}
                      className="w-full py-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-medium text-[#293E5C] cursor-pointer"
                    >
                      {locale.labels.noPreference}
                    </button>
                  </div>
                )}

                {step === 'confirm' && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <p className="text-xs text-[#52637A]">Phone read digit by digit</p>
                      <p className="mt-1 font-mono text-base font-semibold text-[#0F1F38] tracking-widest">
                        {formatPhoneDigitByDigit(phone)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleConfirmBooking()}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] disabled:opacity-60 rounded-lg cursor-pointer min-h-[48px]"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{submitting ? 'Submitting…' : locale.labels.confirmAndBook}</span>
                    </button>
                  </div>
                )}

                {step !== 'name' && (
                  <button
                    type="button"
                    onClick={() => setStep(STEP_ORDER[Math.max(0, currentIdx - 1)])}
                    className="inline-flex items-center gap-1 text-xs text-[#52637A] hover:text-[#0F1F38] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{locale.labels.backBtn}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </section>

        <aside className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
          <h3 className="font-display font-semibold text-sm text-[#0F1F38]">Booking Summary</h3>
          <dl className="divide-y divide-[#E2E8F0] text-sm">
            {(
              [
                { label: locale.labels.name, value: patientName || '—', target: 'name' as VoiceStep },
                { label: locale.labels.phone, value: phone ? formatPhoneDigitByDigit(phone) : '—', target: 'phone' as VoiceStep },
                { label: locale.labels.department, value: currentIdx >= 2 || step === 'booked' ? department : '—', target: 'department' as VoiceStep },
                { label: locale.labels.doctor, value: currentIdx >= 3 || step === 'booked' ? selectedDoctorName : '—', target: 'doctor' as VoiceStep },
              ] as const
            ).map((row) => (
              <div key={row.label} className="py-2.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <dt className="text-xs text-[#64748B]">{row.label}</dt>
                  <dd className="text-sm font-medium text-[#0F1F38] break-words">{row.value}</dd>
                </div>
                {step !== 'booked' && (
                  <button
                    type="button"
                    onClick={() => setStep(row.target)}
                    className="inline-flex items-center gap-1 text-xs text-[#0D7A75] hover:underline shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                )}
              </div>
            ))}
          </dl>
          <p className="text-[11px] text-[#64748B] leading-relaxed">
            No symptoms or sensitive medical history are collected during voice booking.
          </p>
        </aside>
      </div>
    </div>
  );
}
