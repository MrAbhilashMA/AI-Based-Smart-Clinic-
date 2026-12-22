import type { BookingStatus, LanguageCode } from '../types/clinic';

export const LANGUAGE_OPTIONS: Array<{
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  speechLocale: string;
}> = [
  { code: 'en', label: 'English', nativeLabel: 'English', speechLocale: 'en-IN' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', speechLocale: 'kn-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिंदी', speechLocale: 'hi-IN' },
];

export interface ClinicStrings {
  brandName: string;
  clinicSubtitle: string;
  welcomeTitle: string;
  welcomePrompt: string;
  chooseLanguageLabel: string;
  enterClinic: string;
  entranceHint: string;
  skip3DTour: string;
  openStandardWebsite: string;
  patientLogin: string;
  muted: string;
  soundOn: string;
  qualityHigh: string;
  qualityStandard: string;
  hideControls: string;
  showNavigation: string;
  controlsHint: string;
  backToLobby: string;
  stepBack: string;
  skipMovementAnim: string;
  close: string;
  loadingLabel: string;

  zones: {
    entrance: string;
    lobby: string;
    reception: string;
    waiting: string;
    pharmacy: string;
    corridor: string;
    consultation: string;
    exit: string;
  };

  nav: {
    entrance: string;
    reception: string;
    waiting: string;
    corridor: string;
    pharmacy: string;
    exit: string;
  };

  prompts: {
    receptionist: string;
    computer: string;
    waiting: string;
    pharmacy: string;
    corridor: string;
    pressEToTalk: string;
  };

  speakers: {
    receptionist: string;
    doctor: string;
    pharmacy: string;
  };

  voice: {
    speak: string;
    stopListening: string;
    listening: string;
    speaking: string;
    muteVoice: string;
    unmuteVoice: string;
    replay: string;
    stopSpeaking: string;
    typePlaceholder: string;
    send: string;
    sttUnsupported: string;
    micDenied: string;
    noSpeech: string;
    knPackNote: string;
    youSaid: string;
    assistantLabel: string;
    confirmHint: string;
  };

  reception: {
    greeting: string;
    assistanceReply: string;
    choiceRegister: string;
    choiceLogin: string;
    choiceBook: string;
    choiceCheck: string;
    choiceToken: string;
    choiceHelp: string;
    deskTerminalRegister: string;
    deskTerminalLogin: string;
    deskTerminalBook: string;
    deskTerminalCheck: string;
    deskTerminalToken: string;
    registerIntro: string;
    loginIntro: string;
    tokenIntro: string;
    fullName: string;
    dob: string;
    phone: string;
    gender: string;
    genderPreferNot: string;
    genderFemale: string;
    genderMale: string;
    genderOther: string;
    language: string;
    address: string;
    reasonForVisit: string;
    department: string;
    preferredDoctor: string;
    anyDoctor: string;
    preferredDate: string;
    preferredTime: string;
    portalLoginSection: string;
    loginId: string;
    password: string;
    reviewAndConfirm: string;
    confirmHeading: string;
    editDetails: string;
    confirmAndIssue: string;
    submitting: string;
    registrationDone: string;
    patientId: string;
    patientName: string;
    slotLabel: string;
    statusLabel: string;
    goToWaiting: string;
    openPatientPortal: string;
    signIn: string;
    signingIn: string;
    tokenNumber: string;
    checkTokenStatus: string;
    checking: string;
    noAppointments: string;
    bookNewToken: string;
    awaitingVerification: string;
    demoWaitPrefix: string;
    demoWaitNote: string;
    available: string;
    away: string;
    validationName: string;
    validationPhone: string;
    validationDob: string;
    validationReason: string;
    validationLoginId: string;
    validationPassword: string;
  };

  waiting: {
    title: string;
    subtitle: string;
    liveSyncNote: string;
    checkInStatus: string;
    queueStatus: string;
    assignedDoctor: string;
    notAssignedYet: string;
    checkedInAt: string;
    waitingInstructions: string;
    pendingInstruction: string;
    verifiedInstruction: string;
    waitingInstruction: string;
    calledInstruction: string;
    cancelledInstruction: string;
    doctorReadyAlert: string;
    proceedToDoctor: string;
    goToRoomNow: string;
    talkToReception: string;
    noActiveToken: string;
    enterTokenPrompt: string;
  };

  consultation: {
    title: string;
    welcomeMessage: string;
    inProgressNote: string;
    completedNote: string;
    roomLabel: string;
    privacyNote: string;
    proceedToPharmacy: string;
    leaveClinic: string;
    waitForDoctorFinish: string;
  };

  pharmacy: {
    title: string;
    greeting: string;
    readyGreeting: string;
    dispensedGreeting: string;
    noRxMessage: string;
    rxReleasedLabel: string;
    rxPendingLabel: string;
    statusLabel: string;
    statusNone: string;
    statusProcessing: string;
    statusDispensed: string;
    shelfNotice: string;
    categoriesTitle: string;
    catTablets: string;
    catSyrups: string;
    catOintments: string;
    catSupplies: string;
    leaveClinic: string;
    hoursNote: string;
  };

  exit: {
    title: string;
    goodbye: string;
    summaryTitle: string;
    finishVisit: string;
    reenterLobby: string;
    openPortal: string;
  };

  statuses: Record<BookingStatus, string>;
}

export const CLINIC_STRINGS: Record<LanguageCode, ClinicStrings> = {
  en: {
    brandName: 'Smart Clinic',
    clinicSubtitle: 'Outpatient Care · Queue & Diagnostics',
    welcomeTitle: 'Welcome to our clinic.',
    welcomePrompt: 'Choose your preferred language and enter the clinic to continue.',
    chooseLanguageLabel: 'Preferred Language',
    enterClinic: 'Enter Clinic',
    entranceHint: 'Click the glass doors or press Enter / E to walk inside',
    skip3DTour: 'Skip 3D Tour',
    openStandardWebsite: 'Skip 3D Tour & Open Standard Website',
    patientLogin: 'Patient Login',
    muted: 'Muted',
    soundOn: 'Sound On',
    qualityHigh: 'High',
    qualityStandard: 'Standard',
    hideControls: 'Hide Controls',
    showNavigation: 'Show Navigation',
    controlsHint: 'Drag to look · WASD to walk · E to interact',
    backToLobby: 'Back to Lobby',
    stepBack: 'Step Back',
    skipMovementAnim: 'Skip movement animation',
    close: 'Close',
    loadingLabel: 'Preparing Smart Clinic…',

    zones: {
      entrance: 'Clinic Entrance',
      lobby: 'Clinic Lobby',
      reception: 'Reception Desk',
      waiting: 'Waiting Area',
      pharmacy: 'Pharmacy Dispensary',
      corridor: 'Consultation Corridor',
      consultation: 'Consultation Room',
      exit: 'Clinic Exit',
    },

    nav: {
      entrance: 'Entrance',
      reception: 'Reception',
      waiting: 'Waiting Area',
      corridor: 'Consult Rooms',
      pharmacy: 'Pharmacy',
      exit: 'Exit',
    },

    prompts: {
      receptionist: 'Talk to Receptionist',
      computer: 'Use Registration Desk',
      waiting: 'Sit in Waiting Area',
      pharmacy: 'Visit Pharmacy Counter',
      corridor: 'View Consultation Rooms',
      pressEToTalk: 'Press E to talk to the receptionist',
    },

    speakers: {
      receptionist: 'Front Desk Receptionist',
      doctor: 'Consulting Doctor',
      pharmacy: 'Pharmacy Assistant',
    },

    voice: {
      speak: 'Speak',
      stopListening: 'Stop Listening',
      listening: 'Listening…',
      speaking: 'Speaking…',
      muteVoice: 'Mute Voice',
      unmuteVoice: 'Unmute Voice',
      replay: 'Replay',
      stopSpeaking: 'Stop',
      typePlaceholder: 'Type a message or request…',
      send: 'Send',
      sttUnsupported: 'Voice input is not supported in this browser. You can type below or use the buttons.',
      micDenied: 'Microphone permission was denied. Allow microphone access or type your request below.',
      noSpeech: 'No speech was detected. Try speaking again or type your message.',
      knPackNote: 'Voice availability depends on your browser and installed language packs.',
      youSaid: 'You',
      assistantLabel: 'Voice & Conversation',
      confirmHint: 'Always review and confirm before submitting registration or booking details.',
    },

    reception: {
      greeting: 'Good day! Welcome to Smart Clinic. How may I assist you today?',
      assistanceReply: 'You can register as a new patient, sign in, book an appointment, check an existing token, or take a seat in the waiting area. Which would you like to do?',
      choiceRegister: 'New patient registration',
      choiceLogin: 'Existing patient login / verification',
      choiceBook: 'Book an appointment',
      choiceCheck: 'Check existing booking',
      choiceToken: 'Enter appointment token',
      choiceHelp: 'Request assistance',
      deskTerminalRegister: 'New Patient Registration',
      deskTerminalLogin: 'Patient Sign In & Verification',
      deskTerminalBook: 'Book an Appointment',
      deskTerminalCheck: 'Check Existing Booking',
      deskTerminalToken: 'Token Status & Check-In',
      registerIntro: 'Please fill in your details. Your booking begins as Pending Verification until our front desk confirms it.',
      loginIntro: 'Welcome back! Please sign in with your patient account to check bookings or create a new token.',
      tokenIntro: 'Enter both your booking token number and registered mobile number to verify your live status safely.',
      fullName: 'Full Name *',
      dob: 'Date of Birth *',
      phone: 'Mobile Number *',
      gender: 'Gender (optional)',
      genderPreferNot: 'Prefer not to say',
      genderFemale: 'Female',
      genderMale: 'Male',
      genderOther: 'Other',
      language: 'Language',
      address: 'Address (optional)',
      reasonForVisit: 'Reason for Visit *',
      department: 'Department',
      preferredDoctor: 'Preferred Doctor (optional)',
      anyDoctor: 'Any available doctor',
      preferredDate: 'Preferred Date',
      preferredTime: 'Preferred Time',
      portalLoginSection: 'Create Your Patient Portal Login',
      loginId: 'Email or Username *',
      password: 'Password (min 6 chars) *',
      reviewAndConfirm: 'Review & Confirm',
      confirmHeading: 'Please Confirm Your Details',
      editDetails: 'Edit Details',
      confirmAndIssue: 'Confirm & Issue Token',
      submitting: 'Submitting to Clinic…',
      registrationDone: 'Your request is saved. Please wait for reception verification before proceeding.',
      patientId: 'Patient ID',
      patientName: 'Patient Name',
      slotLabel: 'Appointment',
      statusLabel: 'Status',
      goToWaiting: 'Proceed to Waiting Area',
      openPatientPortal: 'Open My Patient Portal',
      signIn: 'Sign In',
      signingIn: 'Signing in…',
      tokenNumber: 'Token Number',
      checkTokenStatus: 'Check Token Status',
      checking: 'Checking…',
      noAppointments: 'No appointments found for your account yet.',
      bookNewToken: 'Book a New Token',
      awaitingVerification: 'Awaiting front-desk verification & doctor assignment.',
      demoWaitPrefix: 'Demo wait estimate',
      demoWaitNote: 'arithmetic baseline estimate, not ML',
      available: 'Available',
      away: 'Away',
      validationName: 'Please enter the patient’s full name.',
      validationPhone: 'Please enter a valid 10-digit mobile phone number.',
      validationDob: 'Please provide the date of birth.',
      validationReason: 'Please describe the brief reason for your visit.',
      validationLoginId: 'Enter a valid email or username (at least 3 characters).',
      validationPassword: 'Create a portal password with at least 6 characters.',
    },

    waiting: {
      title: 'Waiting Room',
      subtitle: 'Seated lounge · Live clinic queue sync',
      liveSyncNote: 'Updates automatically from the clinic backend. Private patient records are never shown here.',
      checkInStatus: 'Check-In Status',
      queueStatus: 'Queue Status',
      assignedDoctor: 'Assigned Doctor',
      notAssignedYet: 'Pending reception confirmation & assignment',
      checkedInAt: 'Checked in at',
      waitingInstructions: 'Please remain seated in the waiting lounge. We will notify you here as soon as reception assigns your doctor.',
      pendingInstruction: 'Your booking is Pending Verification. Stay near reception while staff confirm your registration.',
      verifiedInstruction: 'Your details are verified! Reception will check you in and assign an available doctor shortly.',
      waitingInstruction: 'You are checked in and waiting in queue. Watch this card for your doctor assignment.',
      calledInstruction: 'You have been called! Please proceed to your assigned consultation room.',
      cancelledInstruction: 'This booking has been cancelled. Please speak with reception if you need to rebook.',
      doctorReadyAlert: 'Your doctor is ready. Please proceed to the consultation room.',
      proceedToDoctor: 'Proceed to Consultation Room',
      goToRoomNow: 'Enter Consultation Room',
      talkToReception: 'Talk to Receptionist',
      noActiveToken: 'No token is linked to this visit yet.',
      enterTokenPrompt: 'Talk to the receptionist or enter your token number to track live status here.',
    },

    consultation: {
      title: 'Consultation Room',
      welcomeMessage: 'Welcome! Please take a seat. I am ready to review your visit.',
      inProgressNote: 'Your consultation is in progress. Clinical notes and prescriptions remain private inside the protected doctor & patient records.',
      completedNote: 'Your consultation is complete. You may proceed to the pharmacy if a prescription was released, or exit the clinic.',
      roomLabel: 'Room',
      privacyNote: 'Private diagnoses and examination notes are strictly restricted to authorized doctor and patient portals.',
      proceedToPharmacy: 'Proceed to Pharmacy',
      leaveClinic: 'Leave Clinic',
      waitForDoctorFinish: 'Waiting for doctor to complete consultation…',
    },

    pharmacy: {
      title: 'Clinic Pharmacy',
      greeting: 'Hello! Welcome to the pharmacy dispensary. How can I help you with your released prescription?',
      readyGreeting: 'Your released prescription is currently being processed by our pharmacy team.',
      dispensedGreeting: 'Your medicines have been marked dispensed. Please review dosing directions inside your Patient Portal.',
      noRxMessage: 'No released prescription is linked to this token yet. Only authorized doctors can release prescriptions.',
      rxReleasedLabel: 'Released prescription on file',
      rxPendingLabel: 'No released prescription yet',
      statusLabel: 'Dispensing Status',
      statusNone: 'Not started',
      statusProcessing: 'Processing prescription',
      statusDispensed: 'Medicines dispensed',
      shelfNotice: 'Visual 3D packaging is illustrative and fictional; it does not reflect live pharmacy stock inventory.',
      categoriesTitle: 'Organized Pharmacy Sections',
      catTablets: 'Tablets & Capsules',
      catSyrups: 'Syrups & Liquids',
      catOintments: 'Ointments & Drops',
      catSupplies: 'Medical Supplies',
      leaveClinic: 'Proceed to Exit',
      hoursNote: 'Open Mon – Sat · 9:00 AM – 5:00 PM',
    },

    exit: {
      title: 'Thank You for Visiting',
      goodbye: 'Thank you for visiting Smart Clinic! We wish you good health and a safe journey home.',
      summaryTitle: 'Visit Summary',
      finishVisit: 'Finish Visit',
      reenterLobby: 'Re-enter Lobby',
      openPortal: 'Open Patient Portal',
    },

    statuses: {
      'Pending Verification': 'Pending Verification',
      Scheduled: 'Scheduled',
      Verified: 'Verified',
      Waiting: 'Waiting',
      Called: 'Called',
      'In Consultation': 'In Consultation',
      Completed: 'Completed',
      Cancelled: 'Cancelled',
    },
  },

  kn: {
    brandName: 'ಸ್ಮಾರ್ಟ್ ಕ್ಲಿನಿಕ್',
    clinicSubtitle: 'ಹೊರರೋಗಿ ಆರೈಕೆ · ಸರದಿ ಮತ್ತು ತಪಾಸಣೆ',
    welcomeTitle: 'ನಮ್ಮ ಕ್ಲಿನಿಕ್‌ಗೆ ಸ್ವಾಗತ.',
    welcomePrompt: 'ಮುಂದುವರೆಯಲು ನಿಮ್ಮ ಆದ್ಯತೆಯ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ ಮತ್ತು ಕ್ಲಿನಿಕ್‌ಗೆ ಪ್ರವೇಶಿಸಿ.',
    chooseLanguageLabel: 'ಆದ್ಯತೆಯ ಭಾಷೆ',
    enterClinic: 'ಕ್ಲಿನಿಕ್‌ಗೆ ಪ್ರವೇಶಿಸಿ',
    entranceHint: 'ಒಳಗೆ ಹೋಗಲು ಗಾಜಿನ ಬಾಗಿಲನ್ನು ಕ್ಲಿಕ್ ಮಾಡಿ ಅಥವಾ Enter / E ಒತ್ತಿ',
    skip3DTour: '3D ಪ್ರವಾಸ ಬಿಡಿ',
    openStandardWebsite: '3D ಬಿಡಿ ಮತ್ತು ಸಾಮಾನ್ಯ ವೆಬ್‌ಸೈಟ್ ತೆರೆಯಿರಿ',
    patientLogin: 'ರೋಗಿಯ ಲಾಗಿನ್',
    muted: 'ಮ್ಯೂಟ್ ಆಗಿದೆ',
    soundOn: 'ಧ್ವನಿ ಆನ್',
    qualityHigh: 'ಉತ್ತಮ',
    qualityStandard: 'ಸಾಮಾನ್ಯ',
    hideControls: 'ನಿಯಂತ್ರಣ ಮರೆಮಾಡಿ',
    showNavigation: 'ನ್ಯಾವಿಗೇಷನ್ ತೋರಿಸಿ',
    controlsHint: 'ನೋಡಲು ಡ್ರ್ಯಾಗ್ ಮಾಡಿ · ನಡೆಯಲು WASD · ಸಂವಾದಕ್ಕೆ E',
    backToLobby: 'ಲಾಬಿಗೆ ಹಿಂತಿರುಗಿ',
    stepBack: 'ಹಿಂದಕ್ಕೆ ಹೋಗಿ',
    skipMovementAnim: 'ಚಲನೆಯ ಅನಿಮೇಷನ್ ಬಿಡಿ',
    close: 'ಮುಚ್ಚಿ',
    loadingLabel: 'ಸ್ಮಾರ್ಟ್ ಕ್ಲಿನಿಕ್ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…',

    zones: {
      entrance: 'ಕ್ಲಿನಿಕ್ ಪ್ರವೇಶದ್ವಾರ',
      lobby: 'ಕ್ಲಿನಿಕ್ ಲಾಬಿ',
      reception: 'ರಿಸೆಪ್ಷನ್ ಡೆಸ್ಕ್',
      waiting: 'ನಿರೀಕ್ಷಣಾ ಕೊಠಡಿ',
      pharmacy: 'ಫಾರ್ಮಸಿ ವಿಭಾಗ',
      corridor: 'ಸಮಾಲೋಚನಾ ಕಾರಿಡಾರ್',
      consultation: 'ಸಮಾಲೋಚನಾ ಕೊಠಡಿ',
      exit: 'ಕ್ಲಿನಿಕ್ ನಿರ್ಗಮನ',
    },

    nav: {
      entrance: 'ಪ್ರವೇಶ',
      reception: 'ರಿಸೆಪ್ಷನ್',
      waiting: 'ನಿರೀಕ್ಷಣೆ',
      corridor: 'ವೈದ್ಯರ ಕೊಠಡಿಗಳು',
      pharmacy: 'ಫಾರ್ಮಸಿ',
      exit: 'ನಿರ್ಗಮನ',
    },

    prompts: {
      receptionist: 'ರಿಸೆಪ್ಷನಿಸ್ಟ್‌ನೊಂದಿಗೆ ಮಾತನಾಡಿ',
      computer: 'ನೋಂದಣಿ ಡೆಸ್ಕ್ ಬಳಸಿ',
      waiting: 'ನಿರೀಕ್ಷಣಾ ಕೊಠಡಿಯಲ್ಲಿ ಕುಳಿತುಕೊಳ್ಳಿ',
      pharmacy: 'ಫಾರ್ಮಸಿ ಕೌಂಟರ್‌ಗೆ ಭೇಟಿ ನೀಡಿ',
      corridor: 'ಸಮಾಲೋಚನಾ ಕೊಠಡಿಗಳನ್ನು ನೋಡಿ',
      pressEToTalk: 'ರಿಸೆಪ್ಷನಿಸ್ಟ್‌ನೊಂದಿಗೆ ಮಾತನಾಡಲು E ಒತ್ತಿ',
    },

    speakers: {
      receptionist: 'ರಿಸೆಪ್ಷನಿಸ್ಟ್',
      doctor: 'ಸಮಾಲೋಚನಾ ವೈದ್ಯರು',
      pharmacy: 'ಫಾರ್ಮಸಿ ಸಹಾಯಕರು',
    },

    voice: {
      speak: 'ಮಾತನಾಡಿ',
      stopListening: 'ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ',
      listening: 'ಕೇಳುತ್ತಿದ್ದೇನೆ…',
      speaking: 'ಮಾತನಾಡುತ್ತಿದೆ…',
      muteVoice: 'ಧ್ವನಿ ಮ್ಯೂಟ್',
      unmuteVoice: 'ಧ್ವನಿ ಆನ್',
      replay: 'ಮತ್ತೆ ಕೇಳಿ',
      stopSpeaking: 'ನಿಲ್ಲಿಸಿ',
      typePlaceholder: 'ನಿಮ್ಮ ಸಂದೇಶ ಅಥವಾ ವಿನಂತಿಯನ್ನು ಟೈಪ್ ಮಾಡಿ…',
      send: 'ಕಳುಹಿಸಿ',
      sttUnsupported: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಬೆಂಬಲಿತವಾಗಿಲ್ಲ. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಬಟನ್ ಬಳಸಿ.',
      micDenied: 'ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
      noSpeech: 'ಯಾವುದೇ ಧ್ವನಿ ಪತ್ತೆಯಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
      knPackNote: 'ಧ್ವನಿ ಲಭ್ಯತೆಯು ನಿಮ್ಮ ಬ್ರೌಸರ್ ಮತ್ತು ಕನ್ನಡ ಭಾಷಾ ಪ್ಯಾಕ್ ಮೇಲೆ ಅವಲಂಬಿತವಾಗಿರುತ್ತದೆ.',
      youSaid: 'ನೀವು',
      assistantLabel: 'ಧ್ವನಿ ಮತ್ತು ಸಂಭಾಷಣೆ',
      confirmHint: 'ನೋಂದಣಿ ಅಥವಾ ಬುಕಿಂಗ್ ಸಲ್ಲಿಸುವ ಮೊದಲು ವಿವರಗಳನ್ನು ದೃಢೀಕರಿಸಿ.',
    },

    reception: {
      greeting: 'ನಮಸ್ಕಾರ! ಸ್ಮಾರ್ಟ್ ಕ್ಲಿನಿಕ್‌ಗೆ ಸ್ವಾಗತ. ನಾನು ನಿಮಗೆ ಇಂದು ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?',
      assistanceReply: 'ನೀವು ಹೊಸ ರೋಗಿಯಾಗಿ ನೋಂದಾಯಿಸಬಹುದು, ಲಾಗಿನ್ ಆಗಬಹುದು, ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬುಕ್ ಮಾಡಬಹುದು, ಟೋಕನ್ ಪರಿಶೀಲಿಸಬಹುದು, ಅಥವಾ ನಿರೀಕ್ಷಣಾ ಕೊಠಡಿಯಲ್ಲಿ ಕುಳಿತುಕೊಳ್ಳಬಹುದು.',
      choiceRegister: 'ಹೊಸ ರೋಗಿಯ ನೋಂದಣಿ',
      choiceLogin: 'ಹಳೆಯ ರೋಗಿಯ ಲಾಗಿನ್ / ಪರಿಶೀಲನೆ',
      choiceBook: 'ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬುಕ್ ಮಾಡಿ',
      choiceCheck: 'ಅಸ್ತಿತ್ವದಲ್ಲಿರುವ ಬುಕಿಂಗ್ ಪರಿಶೀಲಿಸಿ',
      choiceToken: 'ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಟೋಕನ್ ನಮೂದಿಸಿ',
      choiceHelp: 'ಸಹಾಯ ಕೇಳಿ',
      deskTerminalRegister: 'ಹೊಸ ರೋಗಿಯ ನೋಂದಣಿ',
      deskTerminalLogin: 'ರೋಗಿಯ ಲಾಗಿನ್ ಮತ್ತು ಪರಿಶೀಲನೆ',
      deskTerminalBook: 'ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬುಕ್ ಮಾಡಿ',
      deskTerminalCheck: 'ಬುಕಿಂಗ್ ಪರಿಶೀಲನೆ',
      deskTerminalToken: 'ಟೋಕನ್ ಸ್ಥಿತಿ ಮತ್ತು ಚೆಕ್-ಇನ್',
      registerIntro: 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ವಿವರಗಳನ್ನು ಭರ್ತಿ ಮಾಡಿ. ರಿಸೆಪ್ಷನ್ ದೃಢೀಕರಿಸುವವರೆಗೂ ಸ್ಥಿತಿಯು ಪರಿಶೀಲನೆ ಬಾಕಿ ಇರುತ್ತದೆ.',
      loginIntro: 'ಮತ್ತೆ ಸ್ವಾಗತ! ನಿಮ್ಮ ಬುಕಿಂಗ್‌ಗಳನ್ನು ನೋಡಲು ನಿಮ್ಮ ರೋಗಿಯ ಖಾತೆಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.',
      tokenIntro: 'ನಿಮ್ಮ ಟೋಕನ್ ಸಂಖ್ಯೆ ಮತ್ತು ನೋಂದಾಯಿತ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ.',
      fullName: 'ಪೂರ್ಣ ಹೆಸರು *',
      dob: 'ಜನ್ಮ ದಿನಾಂಕ *',
      phone: 'ಮೊಬೈಲ್ ಸಂಖ್ಯೆ *',
      gender: 'ಲಿಂಗ (ಐಚ್ಛಿಕ)',
      genderPreferNot: 'ಹೇಳಲು ಇಷ್ಟಪಡುವುದಿಲ್ಲ',
      genderFemale: 'ಮಹಿಳೆ',
      genderMale: 'ಪುರುಷ',
      genderOther: 'ಇತರ',
      language: 'ಭಾಷೆ',
      address: 'ವಿಳಾಸ (ಐಚ್ಛಿಕ)',
      reasonForVisit: 'ಭೇಟಿಯ ಕಾರಣ *',
      department: 'ವಿಭಾಗ',
      preferredDoctor: 'ಆದ್ಯತೆಯ ವೈದ್ಯರು (ಐಚ್ಛಿಕ)',
      anyDoctor: 'ಯಾವುದೇ ಲಭ್ಯವಿರುವ ವೈದ್ಯರು',
      preferredDate: 'ಆದ್ಯತೆಯ ದಿನಾಂಕ',
      preferredTime: 'ಆದ್ಯತೆಯ ಸಮಯ',
      portalLoginSection: 'ನಿಮ್ಮ ರೋಗಿಯ ಪೋರ್ಟಲ್ ಲಾಗಿನ್ ರಚಿಸಿ',
      loginId: 'ಇಮೇಲ್ ಅಥವಾ ಬಳಕೆದಾರಹೆಸರು *',
      password: 'ಪಾಸ್‌ವರ್ಡ್ (ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳು) *',
      reviewAndConfirm: 'ಪರಿಶೀಲಿಸಿ ಮತ್ತು ದೃಢೀಕರಿಸಿ',
      confirmHeading: 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ವಿವರಗಳನ್ನು ದೃಢೀಕರಿಸಿ',
      editDetails: 'ವಿವರಗಳನ್ನು ತಿದ್ದುಪಡಿ ಮಾಡಿ',
      confirmAndIssue: 'ದೃಢೀಕರಿಸಿ ಮತ್ತು ಟೋಕನ್ ಪಡೆಯಿರಿ',
      submitting: 'ಕ್ಲಿನಿಕ್‌ಗೆ ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ…',
      registrationDone: 'ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು ಉಳಿಸಲಾಗಿದೆ. ಮುಂದುವರೆಯುವ ಮೊದಲು ರಿಸೆಪ್ಷನ್ ಪರಿಶೀಲನೆಗಾಗಿ ನಿರೀಕ್ಷಿಸಿ.',
      patientId: 'ರೋಗಿಯ ಐಡಿ',
      patientName: 'ರೋಗಿಯ ಹೆಸರು',
      slotLabel: 'ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್',
      statusLabel: 'ಸ್ಥಿತಿ',
      goToWaiting: 'ನಿರೀಕ್ಷಣಾ ಕೊಠಡಿಗೆ ಹೋಗಿ',
      openPatientPortal: 'ನನ್ನ ಪೋರ್ಟಲ್ ತೆರೆಯಿರಿ',
      signIn: 'ಸೈನ್ ಇನ್',
      signingIn: 'ಸೈನ್ ಇನ್ ಆಗುತ್ತಿದೆ…',
      tokenNumber: 'ಟೋಕನ್ ಸಂಖ್ಯೆ',
      checkTokenStatus: 'ಟೋಕನ್ ಸ್ಥಿತಿ ನೋಡಿ',
      checking: 'ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…',
      noAppointments: 'ನಿಮ್ಮ ಖಾತೆಗೆ ಇನ್ನೂ ಯಾವುದೇ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಇಲ್ಲ.',
      bookNewToken: 'ಹೊಸ ಟೋಕನ್ ಬುಕ್ ಮಾಡಿ',
      awaitingVerification: 'ರಿಸೆಪ್ಷನ್ ಪರಿಶೀಲನೆ ಮತ್ತು ವೈದ್ಯರ ನೇಮಕಾತಿಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ.',
      demoWaitPrefix: 'ಅಂದಾಜು ಕಾಯುವ ಸಮಯ',
      demoWaitNote: 'ಮೂಲ ಲೆಕ್ಕಾಚಾರದ ಅಂದಾಜು, ML ಅಲ್ಲ',
      available: 'ಲಭ್ಯವಿದ್ದಾರೆ',
      away: 'ಲಭ್ಯವಿಲ್ಲ',
      validationName: 'ದಯವಿಟ್ಟು ಪೂರ್ಣ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
      validationPhone: 'ದಯವಿಟ್ಟು ಮಾನ್ಯ 10-ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ.',
      validationDob: 'ದಯವಿಟ್ಟು ಜನ್ಮ ದಿನಾಂಕವನ್ನು ನಮೂದಿಸಿ.',
      validationReason: 'ದಯವಿಟ್ಟು ಭೇಟಿಯ ಕಾರಣವನ್ನು ನಮೂದಿಸಿ.',
      validationLoginId: 'ಮಾನ್ಯ ಇಮೇಲ್ ಅಥವಾ ಬಳಕೆದಾರಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
      validationPassword: 'ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳ ಪಾಸ್‌ವರ್ಡ್ ರಚಿಸಿ.',
    },

    waiting: {
      title: 'ನಿರೀಕ್ಷಣಾ ಕೊಠಡಿ',
      subtitle: 'ನೇರ ಕ್ಲಿನಿಕ್ ಸರದಿ ನವೀಕರಣ',
      liveSyncNote: 'ಕ್ಲಿನಿಕ್ ಬ್ಯಾಕೆಂಡ್‌ನಿಂದ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ನವೀಕರಣಗೊಳ್ಳುತ್ತದೆ.',
      checkInStatus: 'ಚೆಕ್-ಇನ್ ಸ್ಥಿತಿ',
      queueStatus: 'ಸರದಿ ಸ್ಥಿತಿ',
      assignedDoctor: 'ನೇಮಿತ ವೈದ್ಯರು',
      notAssignedYet: 'ರಿಸೆಪ್ಷನ್ ದೃಢೀಕರಣ ಮತ್ತು ನೇಮಕಾತಿ ಬಾಕಿ ಇದೆ',
      checkedInAt: 'ಚೆಕ್-ಇನ್ ಸಮಯ',
      waitingInstructions: 'ದಯವಿಟ್ಟು ನಿರೀಕ್ಷಣಾ ಕೊಠಡಿಯಲ್ಲಿ ಕುಳಿತುಕೊಳ್ಳಿ. ವೈದ್ಯರ ನೇಮಕಾತಿ ಆದ ತಕ್ಷಣ ಇಲ್ಲಿ ಸೂಚಿಸಲಾಗುತ್ತದೆ.',
      pendingInstruction: 'ನಿಮ್ಮ ಬುಕಿಂಗ್ ಪರಿಶೀಲನೆ ಬಾಕಿ ಇದೆ. ದಯವಿಟ್ಟು ರಿಸೆಪ್ಷನ್ ಬಳಿ ನಿರೀಕ್ಷಿಸಿ.',
      verifiedInstruction: 'ನಿಮ್ಮ ವಿವರಗಳು ಪರಿಶೀಲನೆಯಾಗಿವೆ! ಶೀಘ್ರದಲ್ಲೇ ವೈದ್ಯರನ್ನು ನೇಮಿಸಲಾಗುತ್ತದೆ.',
      waitingInstruction: 'ನೀವು ಚೆಕ್-ಇನ್ ಆಗಿದ್ದೀರಿ ಮತ್ತು ಸರದಿಯಲ್ಲಿ ಕಾಯುತ್ತಿದ್ದೀರಿ.',
      calledInstruction: 'ನಿಮ್ಮನ್ನು ಕರೆಯಲಾಗಿದೆ! ದಯವಿಟ್ಟು ಸಮಾಲೋಚನಾ ಕೊಠಡಿಗೆ ತೆರಳಿ.',
      cancelledInstruction: 'ಈ ಬುಕಿಂಗ್ ರದ್ದಾಗಿದೆ. ಮರು-ಬುಕ್ ಮಾಡಲು ರಿಸೆಪ್ಷನ್‌ಗೆ ಮಾತನಾಡಿ.',
      doctorReadyAlert: 'ನಿಮ್ಮ ವೈದ್ಯರು ಸಿದ್ಧರಾಗಿದ್ದಾರೆ. ದಯವಿಟ್ಟು ಸಮಾಲೋಚನಾ ಕೊಠಡಿಗೆ ತೆರಳಿ.',
      proceedToDoctor: 'ಸಮಾಲೋಚನಾ ಕೊಠಡಿಗೆ ತೆರಳಿ',
      goToRoomNow: 'ವೈದ್ಯರ ಕೊಠಡಿಗೆ ಪ್ರವೇಶಿಸಿ',
      talkToReception: 'ರಿಸೆಪ್ಷನಿಸ್ಟ್‌ನೊಂದಿಗೆ ಮಾತನಾಡಿ',
      noActiveToken: 'ಈ ಭೇಟಿಗೆ ಇನ್ನೂ ಯಾವುದೇ ಟೋಕನ್ ಲಿಂಕ್ ಆಗಿಲ್ಲ.',
      enterTokenPrompt: 'ಸ್ಥಿತಿ ಟ್ರ್ಯಾಕ್ ಮಾಡಲು ರಿಸೆಪ್ಷನಿಸ್ಟ್‌ನೊಂದಿಗೆ ಮಾತನಾಡಿ ಅಥವಾ ಟೋಕನ್ ನಮೂದಿಸಿ.',
    },

    consultation: {
      title: 'ಸಮಾಲೋಚನಾ ಕೊಠಡಿ',
      welcomeMessage: 'ಸ್ವಾಗತ! ದಯವಿಟ್ಟು ಕುಳಿತುಕೊಳ್ಳಿ. ನಿಮ್ಮ ಭೇಟಿಯನ್ನು ಪರಿಶೀಲಿಸಲು ನಾನು ಸಿದ್ಧನಾಗಿದ್ದೇನೆ.',
      inProgressNote: 'ನಿಮ್ಮ ಸಮಾಲೋಚನೆ ನಡೆಯುತ್ತಿದೆ. ವೈದ್ಯಕೀಯ ಟಿಪ್ಪಣಿಗಳು ಗೌಪ್ಯವಾಗಿರುತ್ತವೆ.',
      completedNote: 'ನಿಮ್ಮ ಸಮಾಲೋಚನೆ ಪೂರ್ಣಗೊಂಡಿದೆ. ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ಬಿಡುಗಡೆಯಾಗಿದ್ದರೆ ಫಾರ್ಮಸಿಗೆ ತೆರಳಿ ಅಥವಾ ನಿರ್ಗಮಿಸಿ.',
      roomLabel: 'ಕೊಠಡಿ',
      privacyNote: 'ಖಾಸಗಿ ರೋಗನಿರ್ಣಯ ಮತ್ತು ಟಿಪ್ಪಣಿಗಳು ಅಧಿಕೃತ ಪೋರ್ಟಲ್‌ಗಳಲ್ಲಿ ಮಾತ್ರ ಲಭ್ಯ.',
      proceedToPharmacy: 'ಫಾರ್ಮಸಿಗೆ ತೆರಳಿ',
      leaveClinic: 'ಕ್ಲಿನಿಕ್‌ನಿಂದ ನಿರ್ಗಮಿಸಿ',
      waitForDoctorFinish: 'ವೈದ್ಯರು ಸಮಾಲೋಚನೆ ಪೂರ್ಣಗೊಳಿಸುವವರೆಗೆ ನಿರೀಕ್ಷಿಸಿ…',
    },

    pharmacy: {
      title: 'ಕ್ಲಿನಿಕ್ ಫಾರ್ಮಸಿ',
      greeting: 'ನಮಸ್ಕಾರ! ಫಾರ್ಮಸಿ ವಿಭಾಗಕ್ಕೆ ಸ್ವಾಗತ. ಬಿಡುಗಡೆಯಾದ ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ಕುರಿತು ನಾನು ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?',
      readyGreeting: 'ನಿಮ್ಮ ಬಿಡುಗಡೆಯಾದ ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ಅನ್ನು ನಮ್ಮ ಫಾರ್ಮಸಿ ತಂಡವು ಸಿದ್ಧಪಡಿಸುತ್ತಿದೆ.',
      dispensedGreeting: 'ನಿಮ್ಮ ಔಷಧಿಗಳನ್ನು ವಿತರಿಸಲಾಗಿದೆ. ವಿವರಗಳನ್ನು ನಿಮ್ಮ ರೋಗಿಯ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ನೋಡಿ.',
      noRxMessage: 'ಈ ಟೋಕನ್‌ಗೆ ಇನ್ನೂ ಯಾವುದೇ ಬಿಡುಗಡೆಯಾದ ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ಲಿಂಕ್ ಆಗಿಲ್ಲ.',
      rxReleasedLabel: 'ಬಿಡುಗಡೆಯಾದ ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ಲಭ್ಯವಿದೆ',
      rxPendingLabel: 'ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ಇನ್ನೂ ಬಿಡುಗಡೆಯಾಗಿಲ್ಲ',
      statusLabel: 'ವಿತರಣಾ ಸ್ಥಿತಿ',
      statusNone: 'ಪ್ರಾರಂಭವಾಗಿಲ್ಲ',
      statusProcessing: 'ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ',
      statusDispensed: 'ಔಷಧಿ ವಿತರಿಸಲಾಗಿದೆ',
      shelfNotice: '3D ಶೆಲ್ಫ್ ಪ್ಯಾಕೇಜಿಂಗ್ ದೃಶ್ಯ ಮಾದರಿಯಾಗಿದೆ; ಇದು ನೈಜ ಸ್ಟಾಕ್ ಮಾಹಿತಿಯನ್ನು ತೋರಿಸುವುದಿಲ್ಲ.',
      categoriesTitle: 'ಫಾರ್ಮಸಿ ವಿಭಾಗಗಳು',
      catTablets: 'ಮಾತ್ರೆಗಳು ಮತ್ತು ಕ್ಯಾಪ್ಸೂಲ್‌ಗಳು',
      catSyrups: 'ಸಿರಪ್‌ಗಳು ಮತ್ತು ದ್ರವಗಳು',
      catOintments: 'ಮುಲಾಮುಗಳು ಮತ್ತು ಹನಿಗಳು',
      catSupplies: 'ವೈದ್ಯಕೀಯ ಸಾಮಗ್ರಿಗಳು',
      leaveClinic: 'ನಿರ್ಗಮನಕ್ಕೆ ತೆರಳಿ',
      hoursNote: 'ಸೋಮ – ಶನಿ · ಬೆಳಗ್ಗೆ 9:00 – ಸಂಜೆ 5:00',
    },

    exit: {
      title: 'ಭೇಟಿ ನೀಡಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದಗಳು',
      goodbye: 'ಸ್ಮಾರ್ಟ್ ಕ್ಲಿನಿಕ್‌ಗೆ ಭೇಟಿ ನೀಡಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದಗಳು! ನಿಮಗೆ ಉತ್ತಮ ಆರೋಗ್ಯ ಹಾರೈಸುತ್ತೇವೆ.',
      summaryTitle: 'ಭೇಟಿಯ ಸಾರಾಂಶ',
      finishVisit: 'ಭೇಟಿಯನ್ನು ಮುಗಿಸಿ',
      reenterLobby: 'ಲಾಬಿಗೆ ಮತ್ತೆ ಪ್ರವೇಶಿಸಿ',
      openPortal: 'ರೋಗಿಯ ಪೋರ್ಟಲ್ ತೆರೆಯಿರಿ',
    },

    statuses: {
      'Pending Verification': 'ಪರಿಶೀಲನೆ ಬಾಕಿ',
      Scheduled: 'ನಿಗದಿಪಡಿಸಲಾಗಿದೆ',
      Verified: 'ಪರಿಶೀಲಿಸಲಾಗಿದೆ',
      Waiting: 'ನಿರೀಕ್ಷೆಯಲ್ಲಿದೆ',
      Called: 'ಕರೆಯಲಾಗಿದೆ',
      'In Consultation': 'ಸಮಾಲೋಚನೆಯಲ್ಲಿದೆ',
      Completed: 'ಪೂರ್ಣಗೊಂಡಿದೆ',
      Cancelled: 'ರದ್ದಾಗಿದೆ',
    },
  },

  hi: {
    brandName: 'स्मार्ट क्लिनिक',
    clinicSubtitle: 'बाह्यरोगी सेवा · कतार एवं जांच',
    welcomeTitle: 'हमारे क्लिनिक में आपका स्वागत है।',
    welcomePrompt: 'आगे बढ़ने के लिए अपनी पसंदीदा भाषा चुनें और क्लिनिक में प्रवेश करें।',
    chooseLanguageLabel: 'पसंदीदा भाषा',
    enterClinic: 'क्लिनिक में प्रवेश करें',
    entranceHint: 'अंदर जाने के लिए कांच के दरवाज़े पर क्लिक करें या Enter / E दबाएँ',
    skip3DTour: '3D टूर छोड़ें',
    openStandardWebsite: '3D छोड़ें और सामान्य वेबसाइट खोलें',
    patientLogin: 'रोगी लॉगिन',
    muted: 'म्यूट',
    soundOn: 'ध्वनि चालू',
    qualityHigh: 'उच्च',
    qualityStandard: 'सामान्य',
    hideControls: 'नियंत्रण छुपाएँ',
    showNavigation: 'नेविगेशन दिखाएँ',
    controlsHint: 'देखने के लिए ड्रैग करें · चलने के लिए WASD · बातचीत के लिए E',
    backToLobby: 'लॉबी में वापस जाएँ',
    stepBack: 'पीछे हटें',
    skipMovementAnim: 'चलने का एनिमेशन छोड़ें',
    close: 'बंद करें',
    loadingLabel: 'स्मार्ट क्लिनिक तैयार हो रहा है…',

    zones: {
      entrance: 'क्लिनिक प्रवेश द्वार',
      lobby: 'क्लिनिक लॉबी',
      reception: 'रिसेप्शन डेस्क',
      waiting: 'प्रतीक्षा कक्ष',
      pharmacy: 'फ़ार्मेसी डिस्पेंसरी',
      corridor: 'परामर्श गलियारा',
      consultation: 'परामर्श कक्ष',
      exit: 'क्लिनिक निकास',
    },

    nav: {
      entrance: 'प्रवेश',
      reception: 'रिसेप्शन',
      waiting: 'प्रतीक्षा कक्ष',
      corridor: 'डॉक्टर कक्ष',
      pharmacy: 'फ़ार्मेसी',
      exit: 'निकास',
    },

    prompts: {
      receptionist: 'रिसेप्शनिस्ट से बात करें',
      computer: 'पंजीकरण डेस्क का उपयोग करें',
      waiting: 'प्रतीक्षा कक्ष में बैठें',
      pharmacy: 'फ़ार्मेसी काउंटर पर जाएँ',
      corridor: 'परामर्श कक्ष देखें',
      pressEToTalk: 'रिसेप्शनिस्ट से बात करने के लिए E दबाएँ',
    },

    speakers: {
      receptionist: 'रिसेप्शनिस्ट',
      doctor: 'परामर्श चिकित्सक',
      pharmacy: 'फ़ार्मेसी सहायक',
    },

    voice: {
      speak: 'बोलें',
      stopListening: 'सुनना रोकें',
      listening: 'सुन रहे हैं…',
      speaking: 'बोल रहे हैं…',
      muteVoice: 'आवाज़ म्यूट',
      unmuteVoice: 'आवाज़ चालू',
      replay: 'दोबारा सुनें',
      stopSpeaking: 'रोकें',
      typePlaceholder: 'अपना संदेश या अनुरोध टाइप करें…',
      send: 'भेजें',
      sttUnsupported: 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। नीचे टाइप करें या बटन चुनें।',
      micDenied: 'माइक्रोफ़ोन की अनुमति अस्वीकार की गई। अनुमति दें या नीचे टाइप करें।',
      noSpeech: 'कोई आवाज़ सुनाई नहीं दी। दोबारा प्रयास करें या टाइप करें।',
      knPackNote: 'आवाज़ की उपलब्धता आपके ब्राउज़र और भाषा पैक पर निर्भर करती है।',
      youSaid: 'आप',
      assistantLabel: 'वॉइस और संवाद',
      confirmHint: 'पंजीकरण या बुकिंग जमा करने से पहले विवरण की पुष्टि करें।',
    },

    reception: {
      greeting: 'नमस्ते! स्मार्ट क्लिनिक में आपका स्वागत है। आज मैं आपकी क्या सहायता कर सकती हूँ?',
      assistanceReply: 'आप नए रोगी के रूप में पंजीकरण कर सकते हैं, लॉगिन कर सकते हैं, अपॉइंटमेंट बुक कर सकते हैं, टोकन जांच सकते हैं, या प्रतीक्षा कक्ष में बैठ सकते हैं।',
      choiceRegister: 'नए रोगी का पंजीकरण',
      choiceLogin: 'पुराने रोगी लॉगिन / सत्यापन',
      choiceBook: 'अपॉइंटमेंट बुक करें',
      choiceCheck: 'मौजूदा बुकिंग जांचें',
      choiceToken: 'अपॉइंटमेंट टोकन दर्ज करें',
      choiceHelp: 'सहायता का अनुरोध करें',
      deskTerminalRegister: 'नए रोगी का पंजीकरण',
      deskTerminalLogin: 'रोगी साइन इन व सत्यापन',
      deskTerminalBook: 'अपॉइंटमेंट बुक करें',
      deskTerminalCheck: 'बुकिंग की जांच',
      deskTerminalToken: 'टोकन स्थिति व चेक-इन',
      registerIntro: 'कृपया अपना विवरण भरें। रिसेप्शन द्वारा पुष्टि होने तक बुकिंग सत्यापन के लिए लंबित रहेगी।',
      loginIntro: 'वापसी पर स्वागत है! अपनी बुकिंग देखने या नया टोकन लेने के लिए साइन इन करें।',
      tokenIntro: 'अपनी लाइव स्थिति देखने के लिए टोकन नंबर और पंजीकृत मोबाइल नंबर दोनों दर्ज करें।',
      fullName: 'पूरा नाम *',
      dob: 'जन्म तिथि *',
      phone: 'मोबाइल नंबर *',
      gender: 'लिंग (वैकल्पिक)',
      genderPreferNot: 'बताना नहीं चाहते',
      genderFemale: 'महिला',
      genderMale: 'पुरुष',
      genderOther: 'अन्य',
      language: 'भाषा',
      address: 'पता (वैकल्पिक)',
      reasonForVisit: 'मुलाक़ात का कारण *',
      department: 'विभाग',
      preferredDoctor: 'पसंदीदा डॉक्टर (वैकल्पिक)',
      anyDoctor: 'कोई भी उपलब्ध डॉक्टर',
      preferredDate: 'पसंदीदा तारीख',
      preferredTime: 'पसंदीदा समय',
      portalLoginSection: 'अपना रोगी पोर्टल लॉगिन बनाएँ',
      loginId: 'ईमेल या यूज़रनेम *',
      password: 'पासवर्ड (कम से कम 6 अक्षर) *',
      reviewAndConfirm: 'समीक्षा और पुष्टि करें',
      confirmHeading: 'कृपया अपने विवरण की पुष्टि करें',
      editDetails: 'विवरण संपादित करें',
      confirmAndIssue: 'पुष्टि करें और टोकन पाएँ',
      submitting: 'क्लिनिक को भेजा जा रहा है…',
      registrationDone: 'आपका अनुरोध सहेजा गया है। कृपया रिसेप्शन सत्यापन की प्रतीक्षा करें।',
      patientId: 'रोगी आईडी',
      patientName: 'रोगी का नाम',
      slotLabel: 'अपॉइंटमेंट',
      statusLabel: 'स्थिति',
      goToWaiting: 'प्रतीक्षा कक्ष में जाएँ',
      openPatientPortal: 'मेरा रोगी पोर्टल खोलें',
      signIn: 'साइन इन',
      signingIn: 'साइन इन हो रहा है…',
      tokenNumber: 'टोकन नंबर',
      checkTokenStatus: 'टोकन स्थिति देखें',
      checking: 'जांच हो रही है…',
      noAppointments: 'आपके खाते में अभी कोई अपॉइंटमेंट नहीं है।',
      bookNewToken: 'नया टोकन बुक करें',
      awaitingVerification: 'रिसेप्शन सत्यापन और डॉक्टर आवंटन की प्रतीक्षा है।',
      demoWaitPrefix: 'अनुमानित प्रतीक्षा समय',
      demoWaitNote: 'सरल गणनात्मक अनुमान, ML नहीं',
      available: 'उपलब्ध',
      away: 'अनुपलब्ध',
      validationName: 'कृपया रोगी का पूरा नाम दर्ज करें।',
      validationPhone: 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।',
      validationDob: 'कृपया जन्म तिथि दर्ज करें।',
      validationReason: 'कृपया आने का संक्षिप्त कारण लिखें।',
      validationLoginId: 'सही ईमेल या यूज़रनेम दर्ज करें।',
      validationPassword: 'कम से कम 6 अक्षरों का पासवर्ड बनाएँ।',
    },

    waiting: {
      title: 'प्रतीक्षा कक्ष',
      subtitle: 'बैठने का लाउंज · लाइव कतार अपडेट',
      liveSyncNote: 'क्लिनिक बैकएंड से स्वतः अपडेट होता है। निजी विवरण यहाँ कभी नहीं दिखते।',
      checkInStatus: 'चेक-इन स्थिति',
      queueStatus: 'कतार स्थिति',
      assignedDoctor: 'आवंटित डॉक्टर',
      notAssignedYet: 'रिसेप्शन पुष्टि और आवंटन की प्रतीक्षा',
      checkedInAt: 'चेक-इन समय',
      waitingInstructions: 'कृपया प्रतीक्षा कक्ष में आराम से बैठें। डॉक्टर आवंटित होते ही आपको यहाँ सूचित किया जाएगा।',
      pendingInstruction: 'आपकी बुकिंग सत्यापन के लिए लंबित है। कृपया रिसेप्शन के पास प्रतीक्षा करें।',
      verifiedInstruction: 'आपका विवरण सत्यापित हो गया है! जल्द ही डॉक्टर आवंटित किए जाएँगे।',
      waitingInstruction: 'आप चेक-इन हो चुके हैं और कतार में प्रतीक्षा कर रहे हैं।',
      calledInstruction: 'आपको बुलाया गया है! कृपया अपने आवंटित परामर्श कक्ष में जाएँ।',
      cancelledInstruction: 'यह बुकिंग रद्द कर दी गई है। दोबारा बुक करने के लिए रिसेप्शन से बात करें।',
      doctorReadyAlert: 'आपके डॉक्टर तैयार हैं। कृपया परामर्श कक्ष में जाएँ।',
      proceedToDoctor: 'परामर्श कक्ष में जाएँ',
      goToRoomNow: 'डॉक्टर के कक्ष में प्रवेश करें',
      talkToReception: 'रिसेप्शनिस्ट से बात करें',
      noActiveToken: 'इस मुलाक़ात से अभी कोई टोकन जुड़ा नहीं है।',
      enterTokenPrompt: 'लाइव स्थिति देखने के लिए रिसेप्शनिस्ट से बात करें या टोकन दर्ज करें।',
    },

    consultation: {
      title: 'परामर्श कक्ष',
      welcomeMessage: 'स्वागत है! कृपया बैठिए। मैं आपकी मुलाक़ात की समीक्षा के लिए तैयार हूँ।',
      inProgressNote: 'आपका परामर्श चल रहा है। नैदानिक नोट्स और पर्चे निजी और सुरक्षित रहते हैं।',
      completedNote: 'आपका परामर्श पूरा हो गया है। यदि पर्चा जारी हुआ है तो फ़ार्मेसी जाएँ या क्लिनिक से बाहर जाएँ।',
      roomLabel: 'कक्ष',
      privacyNote: 'निजी निदान और जांच नोट्स केवल अधिकृत डॉक्टर व रोगी पोर्टल में दिखते हैं।',
      proceedToPharmacy: 'फ़ार्मेसी में जाएँ',
      leaveClinic: 'क्लिनिक से बाहर जाएँ',
      waitForDoctorFinish: 'डॉक्टर द्वारा परामर्श पूरा करने की प्रतीक्षा…',
    },

    pharmacy: {
      title: 'क्लिनिक फ़ार्मेसी',
      greeting: 'नमस्ते! फ़ार्मेसी डिस्पेंसरी में आपका स्वागत है। जारी किए गए पर्चे के बारे में मैं क्या सहायता करूँ?',
      readyGreeting: 'आपका जारी किया गया पर्चा हमारी फ़ार्मेसी टीम द्वारा तैयार किया जा रहा है।',
      dispensedGreeting: 'आपकी दवाइयाँ वितरित हो चुकी हैं। खुराक के निर्देश अपने रोगी पोर्टल में देखें।',
      noRxMessage: 'इस टोकन से अभी कोई जारी पर्चा जुड़ा नहीं है।',
      rxReleasedLabel: 'जारी किया गया पर्चा उपलब्ध है',
      rxPendingLabel: 'अभी कोई पर्चा जारी नहीं हुआ',
      statusLabel: 'वितरण स्थिति',
      statusNone: 'शुरू नहीं हुआ',
      statusProcessing: 'पर्चा तैयार हो रहा है',
      statusDispensed: 'दवाइयाँ वितरित',
      shelfNotice: '3D शेल्फ पैकेजिंग काल्पनिक और दृष्टांत है; यह वास्तविक स्टॉक नहीं दर्शाती।',
      categoriesTitle: 'फ़ार्मेसी अनुभाग',
      catTablets: 'गोलियाँ और कैप्सूल',
      catSyrups: 'सिरप और तरल',
      catOintments: 'मलहम और ड्रॉप्स',
      catSupplies: 'चिकित्सा आपूर्ति',
      leaveClinic: 'निकास की ओर जाएँ',
      hoursNote: 'सोम – शनि · सुबह 9:00 – शाम 5:00',
    },

    exit: {
      title: 'आने के लिए धन्यवाद',
      goodbye: 'स्मार्ट क्लिनिक में आने के लिए धन्यवाद! हम आपके अच्छे स्वास्थ्य की कामना करते हैं।',
      summaryTitle: 'मुलाक़ात का सारांश',
      finishVisit: 'मुलाक़ात समाप्त करें',
      reenterLobby: 'लॉबी में फिर जाएँ',
      openPortal: 'रोगी पोर्टल खोलें',
    },

    statuses: {
      'Pending Verification': 'सत्यापन लंबित',
      Scheduled: 'निर्धारित',
      Verified: 'सत्यापित',
      Waiting: 'प्रतीक्षारत',
      Called: 'बुलाया गया',
      'In Consultation': 'परामर्श जारी',
      Completed: 'पूर्ण',
      Cancelled: 'रद्द',
    },
  },
};

export function getSpeechLocale(lang: LanguageCode): string {
  return LANGUAGE_OPTIONS.find((l) => l.code === lang)?.speechLocale ?? 'en-IN';
}
