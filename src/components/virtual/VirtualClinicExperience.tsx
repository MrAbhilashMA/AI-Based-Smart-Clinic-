import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  DoorOpen,
  Globe,
  MessageSquare,
  Pill,
  SlidersHorizontal,
  Stethoscope,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import type {
  BookingStatus,
  Department,
  Doctor,
  LanguageCode,
  PharmacyStatus,
  WaitTimeEstimate,
} from '../../types/clinic';
import {
  ClinicCameraMode,
  ClinicSpeakerRole,
  InteractTargetId,
  isWebGLAvailable,
  mountVirtualClinic,
  VirtualClinicController,
} from '../../scene/buildVirtualClinic';
import { ClinicAudioController } from '../../scene/clinicAudio';
import { CLINIC_STRINGS, LANGUAGE_OPTIONS } from '../../i18n/clinicI18n';
import { ClinicVoiceIntent, useClinicVoiceAssistant } from '../../hooks/useClinicVoiceAssistant';
import { formatWaitDuration } from '../../utils/waitTimeEstimator';
import { ConversationMessage, ConversationPanel } from './ConversationPanel';
import { DeskServiceMode, DeskServicePanel, TrackedVisitToken } from './DeskServicePanel';

interface VirtualClinicExperienceProps {
  onSkipTo2D: () => void;
}

interface LiveVisitStatus {
  tokenNumber: string;
  status: BookingStatus;
  department: Department;
  preferredDate?: string;
  timeSlot?: string;
  createdAt: string;
  checkedInAt?: string;
  pharmacyStatus?: PharmacyStatus;
  dispensedAt?: string;
  hasReleasedPrescription?: boolean;
  assignedDoctor: { id?: string; name: string; room: string; department: Department } | null;
  waitEstimate: WaitTimeEstimate;
}

/**
 * Immersive interactive 3D Virtual Clinic with multilingual voice assistant
 * and real backend-driven live patient journey:
 * Entrance -> Reception -> Waiting Room -> Consultation Room -> Pharmacy -> Exit.
 *
 * ZERO backdrop-filter over WebGL canvas. ZERO pulsing dots.
 * STRICT ISOLATION: ZERO links, menus, or references to Reception or Doctor portals.
 */
export function VirtualClinicExperience({ onSkipTo2D }: VirtualClinicExperienceProps) {
  const { user, navigate } = useAuth();
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const ctrlRef = useRef<VirtualClinicController | null>(null);
  const audioRef = useRef<ClinicAudioController | null>(null);
  const doctorsRef = useRef<Doctor[]>([]);

  const [webglOk] = useState(() => isWebGLAvailable());
  const [loadPct, setLoadPct] = useState(10);
  const [ready, setReady] = useState(false);

  const [language, setLanguage] = useState<LanguageCode>('en');
  const t = CLINIC_STRINGS[language];

  const [mode, setMode] = useState<ClinicCameraMode>('entrance');
  const [zone, setZone] = useState<string>(CLINIC_STRINGS.en.zones.entrance);
  const [nearTarget, setNearTarget] = useState<InteractTargetId>('entrance');
  const [dialogueOpen, setDialogueOpen] = useState(false);
  const [deskService, setDeskService] = useState<DeskServiceMode | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const [quality, setQuality] = useState<'standard' | 'high'>('high');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [doctors, setDoctors] = useState<Doctor[]>([]);

  // Live backend-tracked patient journey state (NEVER fake timers or random progress)
  const [trackedToken, setTrackedToken] = useState<TrackedVisitToken | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveVisitStatus | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [doctorReadyAnnounced, setDoctorReadyAnnounced] = useState(false);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);

  const activeSpeakerRole: ClinicSpeakerRole =
    mode === 'consultation'
      ? 'doctor'
      : mode === 'pharmacy'
      ? 'pharmacy'
      : dialogueOpen || deskService || mode === 'receptionist' || mode === 'computer'
      ? 'receptionist'
      : null;

  const speakerLabel =
    activeSpeakerRole === 'doctor'
      ? t.speakers.doctor
      : activeSpeakerRole === 'pharmacy'
      ? t.speakers.pharmacy
      : t.speakers.receptionist;

  const appendStaffMessage = useCallback(
    (role: Exclude<ClinicSpeakerRole, null>, text: string, speakFn: (s: string) => void) => {
      const label =
        role === 'doctor'
          ? CLINIC_STRINGS[language].speakers.doctor
          : role === 'pharmacy'
          ? CLINIC_STRINGS[language].speakers.pharmacy
          : CLINIC_STRINGS[language].speakers.receptionist;
      setMessages((prev) => [
        ...prev.slice(-12),
        { id: `${Date.now()}-${Math.random()}`, sender: 'staff', speakerName: label, text },
      ]);
      speakFn(text);
    },
    [language]
  );

  const handleVoiceAction = useCallback(
    (intent: ClinicVoiceIntent, rawText: string, speakFn: (s: string) => void) => {
      setMessages((prev) => [
        ...prev.slice(-12),
        {
          id: `${Date.now()}-${Math.random()}`,
          sender: 'user',
          speakerName: CLINIC_STRINGS[language].voice.youSaid,
          text: rawText,
        },
      ]);

      const cur = CLINIC_STRINGS[language];
      if (intent === 'register') {
        setDialogueOpen(false);
        ctrlRef.current?.focusComputer();
        setDeskService('register');
        appendStaffMessage('receptionist', cur.reception.registerIntro, speakFn);
      } else if (intent === 'login') {
        setDialogueOpen(false);
        ctrlRef.current?.focusComputer();
        setDeskService('login');
        appendStaffMessage('receptionist', cur.reception.loginIntro, speakFn);
      } else if (intent === 'book') {
        setDialogueOpen(false);
        ctrlRef.current?.focusComputer();
        setDeskService('book');
        appendStaffMessage('receptionist', cur.reception.registerIntro, speakFn);
      } else if (intent === 'check') {
        setDialogueOpen(false);
        ctrlRef.current?.focusComputer();
        setDeskService('check');
        appendStaffMessage('receptionist', cur.reception.tokenIntro, speakFn);
      } else if (intent === 'token') {
        setDialogueOpen(false);
        ctrlRef.current?.focusComputer();
        setDeskService('token');
        appendStaffMessage('receptionist', cur.reception.tokenIntro, speakFn);
      } else if (intent === 'waiting') {
        setDeskService(null);
        setDialogueOpen(false);
        ctrlRef.current?.goToWaitingSeated();
        appendStaffMessage('receptionist', cur.waiting.waitingInstructions, speakFn);
      } else if (intent === 'pharmacy') {
        setDeskService(null);
        setDialogueOpen(false);
        ctrlRef.current?.goToPharmacy();
        appendStaffMessage('pharmacy', cur.pharmacy.greeting, speakFn);
      } else if (intent === 'exit') {
        setDeskService(null);
        setDialogueOpen(false);
        ctrlRef.current?.goToExit();
        appendStaffMessage('receptionist', cur.exit.goodbye, speakFn);
      } else {
        appendStaffMessage('receptionist', cur.reception.assistanceReply, speakFn);
      }
    },
    [appendStaffMessage, language]
  );

  const voiceRef = useRef<ReturnType<typeof useClinicVoiceAssistant> | null>(null);
  const voice = useClinicVoiceAssistant({
    language,
    onUserTranscript: (text, intent) => {
      if (voiceRef.current) {
        handleVoiceAction(intent, text, voiceRef.current.speak);
      }
    },
  });
  voiceRef.current = voice;

  // Sync speaking state to 3D character nod & gesture animation
  useEffect(() => {
    ctrlRef.current?.setSpeakerAnimation(voice.speaking ? activeSpeakerRole : null);
  }, [voice.speaking, activeSpeakerRole]);

  // Fetch public doctors directory
  useEffect(() => {
    let active = true;
    apiClient
      .getPublicDoctors()
      .then((res) => {
        if (!active) return;
        doctorsRef.current = res.doctors;
        setDoctors(res.doctors);
        ctrlRef.current?.setDoctors(res.doctors);
      })
      .catch(() => {
        // Keep graceful defaults offline
      });
    return () => {
      active = false;
    };
  }, []);

  // Refresh public doctors whenever desk terminal opens so availability stays current
  useEffect(() => {
    if (!deskService) return;
    let active = true;
    apiClient
      .getPublicDoctors()
      .then((res) => {
        if (!active) return;
        doctorsRef.current = res.doctors;
        setDoctors(res.doctors);
        ctrlRef.current?.setDoctors(res.doctors);
      })
      .catch(() => {
        // Keep last loaded list if temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, [deskService]);

  // Clear stale status immediately when tracking a different token
  useEffect(() => {
    setLiveStatus(null);
    setPollError(null);
    setDoctorReadyAnnounced(false);
  }, [trackedToken?.tokenNumber, trackedToken?.phone]);

  // Real backend polling every 5 seconds whenever a token is tracked
  useEffect(() => {
    if (!trackedToken) return;
    let active = true;

    const poll = async () => {
      try {
        const res = await apiClient.lookupTokenStatus(trackedToken.tokenNumber, trackedToken.phone);
        if (!active) return;
        setLiveStatus(res.booking);
        setPollError(null);

        if (res.booking.assignedDoctor) {
          ctrlRef.current?.setActiveDoctorInfo(
            res.booking.assignedDoctor.name,
            res.booking.assignedDoctor.room,
            res.booking.assignedDoctor.department
          );
        }

        // Alert patient once when reception assigns doctor / marks Called or In Consultation
        if (
          res.booking.assignedDoctor &&
          ['Waiting', 'Called', 'In Consultation'].includes(res.booking.status) &&
          !doctorReadyAnnounced &&
          (mode === 'waiting_seated' || mode === 'waiting')
        ) {
          setDoctorReadyAnnounced(true);
          const alertMsg = `${CLINIC_STRINGS[language].waiting.doctorReadyAlert} (${res.booking.assignedDoctor.name}, ${res.booking.assignedDoctor.room})`;
          appendStaffMessage('receptionist', alertMsg, voice.speak);
        }
      } catch (err) {
        if (!active) return;
        setPollError(err instanceof Error ? err.message : 'Unable to sync status.');
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [trackedToken, mode, doctorReadyAnnounced, language, appendStaffMessage, voice.speak]);

  // Mount Three.js scene once
  useEffect(() => {
    if (!webglOk) {
      onSkipTo2D();
      return;
    }
    const container = mountRef.current;
    if (!container) return;

    const audio = new ClinicAudioController();
    audioRef.current = audio;

    const reducedMotion =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

    const controller = mountVirtualClinic(container, doctorsRef.current, reducedMotion, {
      onLoadProgress: (pct) => {
        setLoadPct(pct);
        if (pct >= 100) setReady(true);
      },
      onModeChange: (nextMode) => {
        setMode(nextMode);
        if (nextMode === 'receptionist') {
          setDialogueOpen(true);
          audio.playGreetingChime();
          const cur = CLINIC_STRINGS[languageRef.current];
          setMessages([
            {
              id: `greet-${Date.now()}`,
              sender: 'staff',
              speakerName: cur.speakers.receptionist,
              text: cur.reception.greeting,
            },
          ]);
          voiceRef.current?.speak(cur.reception.greeting);
        } else if (nextMode === 'consultation') {
          setDialogueOpen(false);
          const cur = CLINIC_STRINGS[languageRef.current];
          setMessages((prev) => [
            ...prev.slice(-8),
            {
              id: `doc-${Date.now()}`,
              sender: 'staff',
              speakerName: cur.speakers.doctor,
              text: cur.consultation.welcomeMessage,
            },
          ]);
          voiceRef.current?.speak(cur.consultation.welcomeMessage);
        } else if (nextMode === 'pharmacy') {
          setDialogueOpen(false);
          const cur = CLINIC_STRINGS[languageRef.current];
          setMessages((prev) => [
            ...prev.slice(-8),
            {
              id: `ph-${Date.now()}`,
              sender: 'staff',
              speakerName: cur.speakers.pharmacy,
              text: cur.pharmacy.greeting,
            },
          ]);
          voiceRef.current?.speak(cur.pharmacy.greeting);
        } else if (nextMode === 'leaving') {
          setDialogueOpen(false);
          const cur = CLINIC_STRINGS[languageRef.current];
          setMessages((prev) => [
            ...prev.slice(-8),
            {
              id: `bye-${Date.now()}`,
              sender: 'staff',
              speakerName: cur.speakers.receptionist,
              text: cur.exit.goodbye,
            },
          ]);
          voiceRef.current?.speak(cur.exit.goodbye);
        } else if (nextMode === 'explore' || nextMode === 'entrance') {
          setDialogueOpen(false);
        }
      },
      onZoneChange: (z) => setZone(z),
      onNearTarget: (target) => setNearTarget(target),
      onDoorOpened: () => audio.playDoorChime(),
      onInteract: (target) => {
        if (target === 'entrance') controller.enterClinic();
        else if (target === 'receptionist') controller.talkToReceptionist();
        else if (target === 'computer') {
          controller.focusComputer();
          setDialogueOpen(false);
          setDeskService(userRef.current?.role === 'patient' ? 'book' : 'register');
        } else if (target === 'waiting') controller.goToWaitingSeated();
        else if (target === 'pharmacy') controller.goToPharmacy();
        else if (target === 'corridor') controller.goToPreset('corridor');
      },
    });

    ctrlRef.current = controller;
    return () => {
      controller.dispose();
      ctrlRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
  }, [webglOk]);

  const languageRef = useRef(language);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const handleToggleSound = () => {
    const next = audioRef.current?.toggle() ?? false;
    setSoundOn(next);
  };

  const handleToggleQuality = () => {
    const next = quality === 'high' ? 'standard' : 'high';
    setQuality(next);
    ctrlRef.current?.setGraphicsQuality(next);
  };

  const handleReceptionChoice = (id: 'register' | 'login' | 'book' | 'check' | 'token' | 'help') => {
    if (id === 'help') {
      appendStaffMessage('receptionist', t.reception.assistanceReply, voice.speak);
      return;
    }
    setDialogueOpen(false);
    ctrlRef.current?.focusComputer();
    setDeskService(id);
  };

  const handleReturnToLobby = () => {
    setDeskService(null);
    setDialogueOpen(false);
    ctrlRef.current?.returnToLobby();
  };

  const handleGoToWaiting = (tracked?: TrackedVisitToken) => {
    if (tracked) {
      setTrackedToken(tracked);
      setDoctorReadyAnnounced(false);
    }
    setDeskService(null);
    setDialogueOpen(false);
    ctrlRef.current?.goToWaitingSeated();
  };

  const holdMove = (x: number, z: number) => ({
    onPointerDown: () => ctrlRef.current?.setMoveInput(x, z),
    onPointerUp: () => ctrlRef.current?.setMoveInput(0, 0),
    onPointerLeave: () => ctrlRef.current?.setMoveInput(0, 0),
    onPointerCancel: () => ctrlRef.current?.setMoveInput(0, 0),
  });

  const localizedZone =
    zone === 'Clinic Entrance'
      ? t.zones.entrance
      : zone === 'Reception Desk'
      ? t.zones.reception
      : zone === 'Waiting Area'
      ? t.zones.waiting
      : zone === 'Pharmacy'
      ? t.zones.pharmacy
      : zone === 'Consultation Corridor'
      ? t.zones.corridor
      : zone === 'Consultation Room'
      ? t.zones.consultation
      : zone === 'Clinic Exit'
      ? t.zones.exit
      : t.zones.lobby;

  const promptLabel =
    nearTarget === 'receptionist'
      ? t.prompts.receptionist
      : nearTarget === 'computer'
      ? t.prompts.computer
      : nearTarget === 'pharmacy'
      ? t.prompts.pharmacy
      : nearTarget === 'waiting'
      ? t.prompts.waiting
      : nearTarget === 'corridor'
      ? t.prompts.corridor
      : null;

  const showConversationPanel =
    ready &&
    (dialogueOpen ||
      Boolean(deskService) ||
      mode === 'waiting_seated' ||
      mode === 'consultation' ||
      mode === 'pharmacy' ||
      mode === 'leaving');

  const pharmacyStatusText =
    liveStatus?.pharmacyStatus === 'dispensed'
      ? t.pharmacy.statusDispensed
      : liveStatus?.pharmacyStatus === 'processing'
      ? t.pharmacy.statusProcessing
      : t.pharmacy.statusNone;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#DEEBF2] select-none">
      {/* Area A: Isolated WebGL 3D Scene Mount — NEVER apply backdrop-filter over canvas */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Initial Loading Screen */}
      {!ready && (
        <div className="fixed inset-0 z-50 bg-[#0F1F38] text-white flex flex-col items-center justify-center p-6">
          <div className="w-12 h-12 rounded-2xl bg-[#0D7A75] font-display font-bold text-lg flex items-center justify-center">
            SC
          </div>
          <h1 className="mt-5 font-display font-bold text-2xl tracking-tight">{t.brandName}</h1>
          <p className="mt-2 text-sm text-white/75">{t.loadingLabel}</p>
          <div className="mt-6 w-64 h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-[#7FE0D8] transition-all duration-300"
              style={{ width: `${loadPct}%` }}
            />
          </div>
          <button
            type="button"
            onClick={onSkipTo2D}
            className="mt-8 px-4 py-2 text-xs font-medium text-white/80 hover:text-white underline cursor-pointer"
          >
            {t.openStandardWebsite}
          </button>
        </div>
      )}

      {/* Top Bar with live Language Switcher */}
      <header className="fixed top-0 left-0 right-0 z-30 h-14 px-3 sm:px-5 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#0F1F38]/92 text-white border border-white/15 shadow-md">
          <span className="w-7 h-7 rounded-lg bg-[#0D7A75] font-display font-bold text-xs flex items-center justify-center">
            SC
          </span>
          <div className="leading-tight">
            <p className="font-display font-bold text-xs sm:text-sm whitespace-nowrap">
              {t.brandName}
            </p>
            <p className="text-[10px] text-[#7FE0D8] whitespace-nowrap">{localizedZone}</p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          {/* Persistent Language Switcher */}
          <div className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[#0F1F38]/92 text-white border border-white/15">
            <Globe className="w-3.5 h-3.5 text-[#7FE0D8] shrink-0" />
            <label htmlFor="clinic-top-lang" className="sr-only">
              {t.chooseLanguageLabel}
            </label>
            <select
              id="clinic-top-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="text-[#0F1F38]">
                  {opt.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundOn ? t.muted : t.soundOn}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#0F1F38]/90 hover:bg-[#0F1F38] text-white text-xs font-medium border border-white/15 cursor-pointer"
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5 text-[#7FE0D8]" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{soundOn ? t.soundOn : t.muted}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleQuality}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#0F1F38]/90 hover:bg-[#0F1F38] text-white text-xs font-medium border border-white/15 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#7FE0D8]" />
            <span>{quality === 'high' ? t.qualityHigh : t.qualityStandard}</span>
          </button>

          <button
            type="button"
            onClick={onSkipTo2D}
            className="px-2.5 sm:px-3 py-2 rounded-xl bg-white/95 hover:bg-white text-[#0F1F38] text-xs font-semibold shadow-md cursor-pointer whitespace-nowrap"
          >
            {t.skip3DTour}
          </button>

          <button
            type="button"
            onClick={() => navigate('/patient')}
            className="px-2.5 sm:px-3 py-2 rounded-xl bg-[#0D7A75] hover:bg-[#095E5A] text-white text-xs font-semibold shadow-md cursor-pointer whitespace-nowrap"
          >
            {t.patientLogin}
          </button>
        </div>
      </header>

      {/* Scene A: Pre-Entry Language Selection + Enter Clinic */}
      {ready && mode === 'entrance' && !deskService && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,460px)] rounded-2xl bg-[#0F1F38]/94 text-white border border-white/20 shadow-2xl p-6 text-center space-y-4">
          <div>
            <p className="font-display font-bold text-xl tracking-tight">{t.welcomeTitle}</p>
            <p className="mt-1.5 text-sm text-white/80">{t.welcomePrompt}</p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7FE0D8]">
              {t.chooseLanguageLabel}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`py-2.5 px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    language === opt.code
                      ? 'bg-[#0D7A75] border-[#7FE0D8] text-white'
                      : 'bg-white/10 border-white/20 text-white/85 hover:bg-white/20'
                  }`}
                >
                  {opt.nativeLabel}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => ctrlRef.current?.enterClinic()}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-[#0F1F38] bg-white hover:bg-[#EDF7F6] rounded-xl transition-colors cursor-pointer min-h-[46px]"
          >
            <DoorOpen className="w-4 h-4 text-[#0D7A75]" />
            <span>{t.enterClinic}</span>
          </button>
          <p className="text-[11px] text-white/65">{t.entranceHint}</p>
        </div>
      )}

      {/* Transit to Consultation Room: Skip Animation Control */}
      {ready && mode === 'transit_to_doctor' && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-40">
          <button
            type="button"
            onClick={() =>
              ctrlRef.current?.enterAssignedConsultation(liveStatus?.assignedDoctor?.id, true)
            }
            className="px-5 py-2.5 rounded-xl bg-[#0F1F38] text-white text-xs font-semibold border border-white/20 shadow-xl cursor-pointer"
          >
            {t.skipMovementAnim}
          </button>
        </div>
      )}

      {/* Explore Mode Proximity Prompt */}
      {ready && mode === 'explore' && promptLabel && !dialogueOpen && !deskService && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            onClick={() => ctrlRef.current?.triggerInteract()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D7A75] hover:bg-[#095E5A] text-white text-sm font-semibold shadow-xl cursor-pointer whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4" />
            <span>
              <span className="hidden sm:inline">
                {nearTarget === 'receptionist' ? t.prompts.pressEToTalk : promptLabel}
              </span>
              <span className="sm:hidden">{promptLabel}</span>
            </span>
          </button>
        </div>
      )}

      {/* Mobile Touch Movement Pad */}
      {ready && mode === 'explore' && !dialogueOpen && !deskService && (
        <div className="fixed bottom-24 left-4 z-30 grid grid-cols-3 gap-1.5 md:hidden">
          <div />
          <button
            type="button"
            aria-label="Move forward"
            {...holdMove(0, 1)}
            className="w-11 h-11 rounded-xl bg-[#0F1F38]/88 text-white flex items-center justify-center active:bg-[#0D7A75]"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Move left"
            {...holdMove(-1, 0)}
            className="w-11 h-11 rounded-xl bg-[#0F1F38]/88 text-white flex items-center justify-center active:bg-[#0D7A75]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Move backward"
            {...holdMove(0, -1)}
            className="w-11 h-11 rounded-xl bg-[#0F1F38]/88 text-white flex items-center justify-center active:bg-[#0D7A75]"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Move right"
            {...holdMove(1, 0)}
            className="w-11 h-11 rounded-xl bg-[#0F1F38]/88 text-white flex items-center justify-center active:bg-[#0D7A75]"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Area B: Voice & Conversation Panel (docked bottom-left) */}
      {showConversationPanel && (
        <ConversationPanel
          language={language}
          speakerLabel={speakerLabel}
          messages={messages}
          listening={voice.listening}
          speaking={voice.speaking}
          muted={voice.muted}
          sttSupported={voice.sttSupported}
          error={voice.error}
          onStartListening={voice.startListening}
          onStopListening={voice.stopListening}
          onStopSpeaking={voice.stopSpeaking}
          onReplayLast={voice.replayLast}
          onToggleMute={voice.toggleMute}
          onSubmitText={(text) => {
            const lower = text.toLowerCase();
            let intent: ClinicVoiceIntent = 'help';
            if (/(register|new|ನೋಂದಣಿ|पंजीकरण)/.test(lower)) intent = 'register';
            else if (/(login|sign in|ಲಾಗಿನ್|लॉगिन)/.test(lower)) intent = 'login';
            else if (/(book|slot|ಬುಕ್|बुक)/.test(lower)) intent = 'book';
            else if (/(token|sc-|ಟೋಕನ್|टोकन)/.test(lower)) intent = 'token';
            else if (/(check|status|ಪರಿಶೀಲ|जांच)/.test(lower)) intent = 'check';
            else if (/(wait|seat|ನಿರೀಕ್ಷ|प्रतीक्षा)/.test(lower)) intent = 'waiting';
            else if (/(pharm|med|ಫಾರ್ಮಸಿ|फ़ार्मेसी)/.test(lower)) intent = 'pharmacy';
            else if (/(exit|leave|bye|ನಿರ್ಗಮ|बाहर)/.test(lower)) intent = 'exit';
            handleVoiceAction(intent, text, voice.speak);
          }}
          onClearError={voice.clearError}
        />
      )}

      {/* Area C (Scene B): Receptionist 6-Choice Panel */}
      {dialogueOpen && !deskService && (
        <aside
          className="fixed top-16 right-3 z-40 w-[min(94vw,360px)] rounded-2xl bg-white text-[#0F1F38] shadow-2xl border border-[#CBD5E1] p-4 space-y-3"
          role="dialog"
          aria-label={t.speakers.receptionist}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0D7A75]">
                {t.speakers.receptionist}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#0F1F38]">{t.reception.greeting}</p>
            </div>
            <button
              type="button"
              onClick={handleReturnToLobby}
              className="text-xs font-medium text-[#52637A] hover:bg-slate-100 px-2 py-1 rounded-lg cursor-pointer shrink-0"
            >
              {t.stepBack}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {(
              [
                { id: 'register', label: t.reception.choiceRegister },
                { id: 'login', label: t.reception.choiceLogin },
                { id: 'book', label: t.reception.choiceBook },
                { id: 'check', label: t.reception.choiceCheck },
                { id: 'token', label: t.reception.choiceToken },
                { id: 'help', label: t.reception.choiceHelp },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleReceptionChoice(opt.id)}
                className="px-3.5 py-2.5 text-left text-xs font-semibold rounded-xl border border-[#CBD5E1] bg-[#FAFCFE] hover:bg-[#0D7A75] hover:text-white hover:border-[#0D7A75] transition-colors cursor-pointer"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* Area C (Scene B/C): Docked Desk Terminal */}
      {deskService && (
        <DeskServicePanel
          mode={deskService}
          uiLanguage={language}
          doctors={doctors}
          onClose={handleReturnToLobby}
          onReturnToLobby={handleReturnToLobby}
          onGoToWaiting={handleGoToWaiting}
          onTokenTracked={(tracked) => {
            setTrackedToken(tracked);
            setDoctorReadyAnnounced(false);
          }}
          onMonitorState={(state, detail) => ctrlRef.current?.setMonitorState(state, detail)}
          onSwitchMode={(next) => setDeskService(next)}
          onSpeakPrompt={(txt) => appendStaffMessage('receptionist', txt, voice.speak)}
        />
      )}

      {/* Area C (Scene D): Waiting Room Live Backend Status Card */}
      {mode === 'waiting_seated' && !deskService && !dialogueOpen && (
        <aside className="fixed top-16 right-3 z-30 w-[min(94vw,360px)] rounded-2xl bg-white text-[#0F1F38] shadow-2xl border border-[#CBD5E1] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0D7A75]">
                {t.waiting.title}
              </p>
              <p className="text-xs text-[#52637A]">{t.waiting.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={handleReturnToLobby}
              className="text-xs font-medium text-[#293E5C] bg-[#F5F7FA] hover:bg-[#E2E8F0] px-2.5 py-1 rounded-lg cursor-pointer"
            >
              {t.backToLobby}
            </button>
          </div>

          {!trackedToken ? (
            <div className="space-y-2.5 text-xs text-[#52637A]">
              <p className="font-medium text-[#0F1F38]">{t.waiting.noActiveToken}</p>
              <p>{t.waiting.enterTokenPrompt}</p>
              <button
                type="button"
                onClick={() => ctrlRef.current?.talkToReceptionist()}
                className="w-full py-2 text-xs font-semibold text-white bg-[#0D7A75] rounded-xl cursor-pointer"
              >
                {t.waiting.talkToReception}
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#EDF7F6] border border-[#0D7A75]/25">
                <span className="font-mono text-2xl font-bold text-[#0F1F38]">
                  {trackedToken.tokenNumber}
                </span>
                <span className="font-semibold text-[#0D7A75]">
                  {liveStatus ? t.statuses[liveStatus.status] : t.reception.checking}
                </span>
              </div>

              {pollError && <p className="text-red-700 text-[11px]">{pollError}</p>}

              {liveStatus && (
                <dl className="divide-y divide-[#E2E8F0]">
                  <div className="py-1.5 flex justify-between gap-2">
                    <dt className="text-[#52637A]">{t.waiting.checkInStatus}</dt>
                    <dd className="font-semibold text-right">
                      {liveStatus.checkedInAt ? t.statuses.Waiting : t.statuses[liveStatus.status]}
                    </dd>
                  </div>
                  <div className="py-1.5 flex justify-between gap-2">
                    <dt className="text-[#52637A]">{t.waiting.assignedDoctor}</dt>
                    <dd className="font-semibold text-right text-[#0D7A75]">
                      {liveStatus.assignedDoctor
                        ? `${liveStatus.assignedDoctor.name} (${liveStatus.assignedDoctor.room})`
                        : t.waiting.notAssignedYet}
                    </dd>
                  </div>
                  <div className="py-1.5 flex justify-between gap-2">
                    <dt className="text-[#52637A]">{t.reception.demoWaitPrefix}</dt>
                    <dd className="font-mono">
                      {formatWaitDuration(liveStatus.waitEstimate.estimatedMinutes)}
                    </dd>
                  </div>
                </dl>
              )}

              <p className="text-[11px] text-[#52637A] bg-[#F8FAFC] rounded-xl p-2.5 border border-[#E2E8F0]">
                {liveStatus?.status === 'Pending Verification'
                  ? t.waiting.pendingInstruction
                  : liveStatus?.status === 'Scheduled' || liveStatus?.status === 'Verified'
                  ? t.waiting.verifiedInstruction
                  : liveStatus?.status === 'Called' || liveStatus?.status === 'In Consultation'
                  ? t.waiting.calledInstruction
                  : liveStatus?.status === 'Cancelled'
                  ? t.waiting.cancelledInstruction
                  : t.waiting.waitingInstruction}
              </p>

              {liveStatus?.assignedDoctor &&
                ['Waiting', 'Called', 'In Consultation'].includes(liveStatus.status) && (
                  <button
                    type="button"
                    onClick={() =>
                      ctrlRef.current?.enterAssignedConsultation(
                        liveStatus.assignedDoctor?.id,
                        false
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer"
                  >
                    <Stethoscope className="w-4 h-4" />
                    <span>{t.waiting.goToRoomNow}</span>
                  </button>
                )}

              <p className="text-[10px] text-[#64748B]">{t.waiting.liveSyncNote}</p>
            </div>
          )}
        </aside>
      )}

      {/* Area C (Scene F): Consultation Room Panel (zero private clinical notes exposed) */}
      {mode === 'consultation' && !deskService && (
        <aside className="fixed top-16 right-3 z-30 w-[min(94vw,360px)] rounded-2xl bg-white text-[#0F1F38] shadow-2xl border border-[#CBD5E1] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0D7A75]">
                {t.consultation.title}
              </p>
              <p className="text-sm font-bold text-[#0F1F38]">
                {liveStatus?.assignedDoctor?.name ?? t.speakers.doctor}
              </p>
              <p className="text-xs text-[#52637A]">
                {t.consultation.roomLabel}: {liveStatus?.assignedDoctor?.room ?? 'Room 101'}
              </p>
            </div>
          </div>

          <p className="text-xs text-[#293E5C] bg-[#EDF7F6] rounded-xl p-3 border border-[#0D7A75]/20">
            {liveStatus?.status === 'Completed'
              ? t.consultation.completedNote
              : t.consultation.inProgressNote}
          </p>

          <p className="text-[11px] text-[#64748B]">{t.consultation.privacyNote}</p>

          <div className="flex flex-col gap-2 pt-1">
            {liveStatus?.status === 'Completed' && liveStatus.hasReleasedPrescription && (
              <button
                type="button"
                onClick={() => ctrlRef.current?.goToPharmacy()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer"
              >
                <Pill className="w-4 h-4" />
                <span>{t.consultation.proceedToPharmacy}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => ctrlRef.current?.goToExit()}
              className="w-full py-2 text-xs font-semibold text-[#0F1F38] border border-[#CBD5E1] hover:bg-slate-50 rounded-xl cursor-pointer"
            >
              {t.consultation.leaveClinic}
            </button>
          </div>
        </aside>
      )}

      {/* Area C (Scene G): Pharmacy Dispensary Panel */}
      {mode === 'pharmacy' && !deskService && (
        <aside className="fixed top-16 right-3 z-30 w-[min(94vw,360px)] rounded-2xl bg-white text-[#0F1F38] shadow-2xl border border-[#CBD5E1] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0D7A75]">
                {t.pharmacy.title}
              </p>
              <p className="text-xs text-[#52637A]">{t.pharmacy.hoursNote}</p>
            </div>
            <button
              type="button"
              onClick={handleReturnToLobby}
              className="text-xs font-medium text-[#293E5C] bg-[#F5F7FA] px-2.5 py-1 rounded-lg cursor-pointer"
            >
              {t.backToLobby}
            </button>
          </div>

          <div className="p-3 rounded-xl bg-[#EDF7F6] border border-[#0D7A75]/25 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-[#52637A]">{t.pharmacy.statusLabel}</span>
              <span className="font-semibold text-[#0D7A75]">{pharmacyStatusText}</span>
            </div>
            <p className="text-[#293E5C]">
              {!liveStatus?.hasReleasedPrescription
                ? t.pharmacy.noRxMessage
                : liveStatus.pharmacyStatus === 'dispensed'
                ? t.pharmacy.dispensedGreeting
                : liveStatus.pharmacyStatus === 'processing'
                ? t.pharmacy.readyGreeting
                : t.pharmacy.rxReleasedLabel}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">{t.pharmacy.catTablets}</div>
            <div className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">{t.pharmacy.catSyrups}</div>
            <div className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">{t.pharmacy.catOintments}</div>
            <div className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">{t.pharmacy.catSupplies}</div>
          </div>

          <p className="text-[10px] text-[#64748B]">{t.pharmacy.shelfNotice}</p>

          <button
            type="button"
            onClick={() => ctrlRef.current?.goToExit()}
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer"
          >
            {t.pharmacy.leaveClinic}
          </button>
        </aside>
      )}

      {/* Area C (Scene H): Leaving the Clinic Summary */}
      {mode === 'leaving' && !deskService && (
        <aside className="fixed top-16 right-3 z-30 w-[min(94vw,360px)] rounded-2xl bg-white text-[#0F1F38] shadow-2xl border border-[#CBD5E1] p-5 space-y-3.5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0D7A75]">
              {t.exit.title}
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0F1F38]">{t.exit.goodbye}</p>
          </div>

          {liveStatus && (
            <dl className="divide-y divide-[#E2E8F0] text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3">
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#52637A]">{t.reception.tokenNumber}</dt>
                <dd className="font-mono font-bold">{liveStatus.tokenNumber}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#52637A]">{t.reception.statusLabel}</dt>
                <dd className="font-semibold text-[#0D7A75]">{t.statuses[liveStatus.status]}</dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-[#52637A]">{t.pharmacy.statusLabel}</dt>
                <dd>{pharmacyStatusText}</dd>
              </div>
            </dl>
          )}

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => navigate('/patient')}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#0D7A75] hover:bg-[#095E5A] rounded-xl cursor-pointer"
            >
              {t.exit.finishVisit}
            </button>
            <button
              type="button"
              onClick={handleReturnToLobby}
              className="w-full py-2 text-xs font-semibold text-[#0F1F38] border border-[#CBD5E1] hover:bg-slate-50 rounded-xl cursor-pointer"
            >
              {t.exit.reenterLobby}
            </button>
          </div>
        </aside>
      )}

      {/* Public Corridor Directory Info */}
      {mode === 'corridor' && !dialogueOpen && !deskService && (
        <aside className="fixed top-16 right-3 z-30 w-[min(94vw,360px)] rounded-2xl bg-white text-[#0F1F38] shadow-2xl border border-[#CBD5E1] p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-display font-bold text-sm">{t.zones.corridor}</h2>
            <button
              type="button"
              onClick={handleReturnToLobby}
              className="text-xs font-medium text-[#293E5C] bg-[#F5F7FA] px-2.5 py-1 rounded-lg cursor-pointer"
            >
              {t.backToLobby}
            </button>
          </div>
          <div className="space-y-1.5 text-xs">
            {doctors.map((doc) => (
              <div
                key={doc.id}
                className="p-2.5 rounded-xl bg-[#FAFCFE] border border-[#E2E8F0] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#0F1F38] truncate">{doc.room}</p>
                  <p className="text-[11px] text-[#52637A] truncate">
                    {doc.name} · {doc.department}
                  </p>
                </div>
                <span className={`font-semibold whitespace-nowrap ${doc.available ? 'text-emerald-700' : 'text-[#64748B]'}`}>
                  {doc.available ? t.reception.available : t.reception.away}
                </span>
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* Collapsible Unified Bottom Navigation Dock (Explore / Lobby) */}
      {ready && mode !== 'entrance' && mode !== 'transit_to_doctor' && !showConversationPanel && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 max-w-[94vw]">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#0F1F38]/90 text-white text-[11px] font-medium border border-white/15 cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>{t.showNavigation}</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>{t.hideControls}</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-2xl bg-[#0F1F38]/94 text-white border border-white/15 shadow-xl overflow-x-auto max-w-full">
              {(
                [
                  { id: 'entrance', label: t.nav.entrance },
                  { id: 'reception', label: t.nav.reception },
                  { id: 'waiting', label: t.nav.waiting },
                  { id: 'corridor', label: t.nav.corridor },
                  { id: 'pharmacy', label: t.nav.pharmacy },
                  { id: 'exit', label: t.nav.exit },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => ctrlRef.current?.goToPreset(item.id)}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl hover:bg-white/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {item.label}
                </button>
              ))}
              <span className="hidden lg:inline h-4 w-px bg-white/20 mx-1" aria-hidden="true" />
              <span className="hidden lg:inline text-[11px] text-white/65 px-1 whitespace-nowrap">
                {t.controlsHint}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
