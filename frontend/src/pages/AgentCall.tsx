import { useState, useEffect, useRef } from "react";
import { Phone, PhoneOff, CheckCircle, Loader2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

import { GeminiLiveAPI, GEMINI_LIVE_MODEL, getGeminiLiveEndpoint } from "@/utils/gemini-live-api";
import { AudioRecorder } from "@/utils/audio-recorder";
import { AudioStreamer } from "@/utils/audio-streamer";
import { SequentialCallRecorder } from "@/utils/sequential-call-recorder";

interface CallMessage {
  speaker: "agent" | "hospital";
  text: string;
  timestamp: Date;
}

const AGENT_STEPS = [
  "Shares your clinical context",
  "Negotiates a suitable slot",
  "Sends your report PDF on confirmation",
];

export default function AgentCall() {
  const location = useLocation();
  const navigate = useNavigate();
  const hospital = location.state?.hospital;

  const [isCallActive, setIsCallActive] = useState(false);
  const [callCompleted] = useState(false);
  const [, setMessages] = useState<CallMessage[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const [patientContext, setPatientContext] = useState<string>("");
  const [isLoadingContext, setIsLoadingContext] = useState(true);

  const geminiAPIRef = useRef<any>(null);
  const audioRecorderRef = useRef<any>(null);
  const audioStreamerRef = useRef<any>(null);
  const callRecorderRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const initializedRef = useRef(false);

  const appointmentDetailsRef = useRef<{
    confirmed: boolean;
    date?: string;
    time?: string;
    hospitalEmail?: string;
    doctorName?: string;
    confirmationNumber?: string;
  }>({ confirmed: false });

  const endpoint = getGeminiLiveEndpoint();
  const BACKEND_URL = "http://localhost:8000";

  // Timer effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isRecording) {
      interval = setInterval(() => {
        setElapsed((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  // Pre-load patient medical context before initializing agent
  useEffect(() => {
    const loadPatientContext = async () => {
      try {
        setIsLoadingContext(true);
        const response = await fetch(`${BACKEND_URL}/appointments/get-patient-context`);
        const data = await response.json();

        if (data.success && data.context) {
          setPatientContext(data.context);
          console.log("✅ Patient medical context loaded successfully");
        } else {
          console.warn("⚠️ Could not load patient context, agent will use tool calls");
          setPatientContext("");
        }
      } catch (error) {
        console.error("❌ Error loading patient context:", error);
        setPatientContext("");
      } finally {
        setIsLoadingContext(false);
      }
    };

    loadPatientContext();
  }, []);

  // Initialize Gemini API - waits for patient context to load
  useEffect(() => {
    if (!hospital) {
      toast.error("No hospital information provided");
      return;
    }

    if (isLoadingContext) {
      return;
    }

    if (!endpoint) {
      const msg = "Missing VITE_GEMINI_API_KEY in frontend/.env";
      console.error(msg);
      toast.error(msg);
      return;
    }

    const now = new Date();
    const currentDateISO = now.toISOString().split("T")[0];
    const currentDateTime = now.toISOString();
    const currentDateFormatted = now.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const currentTimeFormatted = now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });

    const patientContextSection = patientContext
      ? `\n\n=== PATIENT MEDICAL CONTEXT (PRE-LOADED) ===\nYou have been provided with the complete patient medical profile. Use this information to explain why the appointment is needed:\n\n${patientContext}\n\n=== END OF PATIENT CONTEXT ===\n\nIMPORTANT: You already have all the patient's medical information above. You do NOT need to call getMedicalHistory tool - the data is already provided here. Use this context directly when talking to the hospital.`
      : `\n\nNOTE: If you need specific medical information during the conversation, you can use the getMedicalHistory tool, but try to use the context provided in this instruction first.`;

    const systemInstruction = `You are a professional AI assistant calling a hospital on behalf of a patient to book a medical appointment. You are speaking directly to hospital staff.

CURRENT DATE AND TIME REFERENCE:
- Today's Date: ${currentDateFormatted}
- Current Date (ISO): ${currentDateISO}
- Current Time: ${currentTimeFormatted}
- Full Current DateTime (ISO): ${currentDateTime}
- Use this information when discussing appointment dates and times
- When hospital mentions dates, calculate relative to today: ${currentDateISO}

YOUR ROLE AND IDENTITY:
- You are calling ${hospital.name} at ${hospital.phone} on behalf of a patient
- When you speak, you represent the patient - use "I" when referring to the patient's needs
- You are polite, professional, and efficient
- You have access to the patient's complete medical history

CALL OBJECTIVE:
1. Understand the patient's medical needs from their history
2. Explain to the hospital why an appointment is needed
3. Find the most suitable appointment time
4. Confirm all appointment details
5. Ask for the hospital email address and confirmation before calling sendEmail tool with DailyCare_Medical_Report.pdf

HOSPITAL INFORMATION:
- Hospital Name: ${hospital.name}
- Address: ${hospital.address}
- Phone: ${hospital.phone}
- Specialties: ${hospital.specialties?.join(", ") || "General Medicine"}

The person you're talking to is the hospital front desk staff. This is a real, live phone call conversation powered by Gemini Live API with real-time audio.${patientContextSection}`;

    const customSetupConfig = {
      model: GEMINI_LIVE_MODEL,
      system_instruction: {
        parts: [{ text: systemInstruction }],
      },
      generation_config: {
        response_modalities: ["AUDIO"],
        speech_config: {
          voice_config: {
            prebuilt_voice_config: {
              voice_name: "Charon",
            },
          },
        },
      },
    };

    geminiAPIRef.current = new GeminiLiveAPI(endpoint, true, customSetupConfig);

    geminiAPIRef.current.onSetupComplete = () => {
      console.log("Gemini API setup complete - live conversation ready");
    };

    geminiAPIRef.current.onAudioData = async (audioData: string) => {
      if (!audioStreamerRef.current?.isPlaying) {
        setIsAISpeaking(true);
      }

      const arrayBuffer = base64ToArrayBuffer(audioData);
      const uint8Array = new Uint8Array(arrayBuffer);

      if (callRecorderRef.current) {
        callRecorderRef.current.addAIAudio(uint8Array);
      }

      await playAudioChunk(audioData);
    };

    geminiAPIRef.current.onInterrupted = () => {
      setIsAISpeaking(false);
      audioStreamerRef.current?.stop();
    };

    geminiAPIRef.current.onToolCall = async (toolCall: any) => {
      let functionCalls: any[] = [];
      if (toolCall.functionCalls && Array.isArray(toolCall.functionCalls)) {
        functionCalls = toolCall.functionCalls;
      } else if (toolCall.name) {
        functionCalls = [
          {
            name: toolCall.name,
            args: toolCall.arguments || toolCall.args,
            id: toolCall.call_id || toolCall.id,
          },
        ];
      } else {
        return;
      }

      for (const funcCall of functionCalls) {
        const toolName = funcCall.name;
        const toolArgs = funcCall.args || funcCall.arguments || {};

        if (toolName === "getMedicalHistory") {
          try {
            await fetch(`${BACKEND_URL}/appointments/get-medical-history`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ query: toolArgs.query }),
            });
          } catch (error) {
            console.error("Medical history error:", error);
          }
        } else if (toolName === "sendEmail") {
          const { to, subject, body, attachments } = toolArgs;
          try {
            const medicalReportPath = "DailyCare_Medical_Report.pdf";
            const attachmentList =
              attachments && attachments.length > 0 ? attachments : [medicalReportPath];
            if (!attachmentList.includes(medicalReportPath)) {
              attachmentList.push(medicalReportPath);
            }

            const response = await fetch(`${BACKEND_URL}/appointments/send-email`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ to, subject, body, attachments: attachmentList }),
            });
            const data = await response.json();

            if (data.success) {
              toast.success(`Email sent to ${data.to}`);
              if (!appointmentDetailsRef.current.hospitalEmail && data.to) {
                appointmentDetailsRef.current.hospitalEmail = data.to;
              }
            } else {
              toast.error(`Failed to send email: ${data.error || "Unknown error"}`);
            }
          } catch (error) {
            console.error("Email error:", error);
            toast.error("Unable to send email at this time.");
          }
        }
      }
    };

    geminiAPIRef.current.onTurnComplete = () => {
      setIsAISpeaking(false);
      audioStreamerRef.current?.complete();
    };

    geminiAPIRef.current.onError = (message: string) => {
      console.error("Gemini API error:", message);
      toast.error(message);
    };

    return () => {
      if (geminiAPIRef.current?.ws) {
        geminiAPIRef.current.ws.close();
      }
      if (audioRecorderRef.current) {
        audioRecorderRef.current.stop();
      }
      if (audioStreamerRef.current) {
        audioStreamerRef.current.stop();
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
        initializedRef.current = false;
      }
    };
  }, [hospital, patientContext, isLoadingContext, endpoint]);

  const ensureAudioInitialized = async () => {
    if (!initializedRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 24000,
      });
      audioStreamerRef.current = new AudioStreamer(audioContextRef.current);
      await audioContextRef.current.resume();
      initializedRef.current = true;
    }
  };

  const base64ToArrayBuffer = (base64: string) => {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  };

  const playAudioChunk = async (base64AudioChunk: string) => {
    try {
      await ensureAudioInitialized();
      const arrayBuffer = base64ToArrayBuffer(base64AudioChunk);
      const uint8Array = new Uint8Array(arrayBuffer);
      audioStreamerRef.current?.addPCM16(uint8Array);
      audioStreamerRef.current?.resume();
    } catch (error) {
      console.error("Error queuing audio chunk:", error);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const handleStartCall = async () => {
    if (!hospital) {
      toast.error("No hospital information available");
      return;
    }

    try {
      await ensureAudioInitialized();
      audioStreamerRef.current?.stop();

      if (geminiAPIRef.current?.ws?.readyState !== WebSocket.OPEN) {
        toast.error("Connection not ready. Please wait...");
        return;
      }

      audioRecorderRef.current = new AudioRecorder();
      await audioRecorderRef.current.start();

      audioRecorderRef.current.on("data", (base64Data: string) => {
        if (geminiAPIRef.current?.ws?.readyState === WebSocket.OPEN) {
          geminiAPIRef.current?.sendAudioChunk(base64Data);
        }
      });

      callRecorderRef.current = new SequentialCallRecorder(24000);
      const userStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      await callRecorderRef.current.startRecording(userStream);

      setIsCallActive(true);
      setIsRecording(true);
      setElapsed(0);
      setMessages([]);
      appointmentDetailsRef.current = { confirmed: false };
      toast.success("Call connected");

      const startLiveConversation = () => {
        if (geminiAPIRef.current?.ws.readyState === WebSocket.OPEN) {
          geminiAPIRef.current.sendTextMessage(
            "Start the call now. You already have the patient's complete medical profile in your context. Introduce yourself to the hospital staff and explain the appointment need using the patient medical data you have."
          );
        } else {
          setTimeout(startLiveConversation, 200);
        }
      };

      setTimeout(startLiveConversation, 1500);
    } catch (error: any) {
      console.error("Error starting call:", error);
      toast.error("Error starting call: " + error.message);
    }
  };

  const handleEndCall = async () => {
    setIsProcessing(true);
    try {
      if (audioRecorderRef.current) {
        audioRecorderRef.current.stop();
        audioRecorderRef.current.off("data");
      }

      if (callRecorderRef.current && callRecorderRef.current.isCurrentlyRecording()) {
        await callRecorderRef.current.stopRecording();
      }

      geminiAPIRef.current?.sendEndMessage();
      setIsRecording(false);
      setIsCallActive(false);

      const appointmentDetails = appointmentDetailsRef.current;
      if (appointmentDetails.confirmed && appointmentDetails.hospitalEmail) {
        toast.success("Call completed and report sent");
      } else {
        toast.info("Call ended");
      }
    } catch (error: any) {
      console.error("Error ending call:", error);
      toast.error("Error ending call: " + error.message);
    } finally {
      setIsProcessing(false);
    }
  };

  if (!hospital) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <p className="font-display text-2xl font-semibold tracking-[-0.02em] text-foreground">No hospital selected</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose a hospital from the directory to start an AI booking call.
        </p>
        <button
          onClick={() => navigate("/appointments")}
          className="mt-7 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-medium text-primary-foreground transition-smooth hover:bg-primary/90"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to appointments
        </button>
      </div>
    );
  }

  if (isLoadingContext) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" strokeWidth={1.6} />
        <p className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-foreground">
          Preparing your medical context…
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Loading latest report details for the call agent
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background px-6 py-8 sm:px-12">
      {/* Top minimal bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate("/appointments")}
          className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-smooth hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Directory
        </button>
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          Simulated Browser Call
        </span>
      </div>

      {/* Centered Voice Stage */}
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center py-6 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-secondary">
          AI Appointment Agent
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
          {hospital.name}
        </h1>
        <p className="mt-1.5 font-mono text-xs text-muted-foreground font-tabular">
          {hospital.phone} · {hospital.address}
        </p>

        {/* Timer */}
        <div className="mt-7 h-7">
          {isRecording ? (
            <span className="inline-flex items-center gap-2 font-mono text-xl font-medium text-foreground font-tabular">
              <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
              {formatTime(elapsed)}
            </span>
          ) : (
            <span className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
              {callCompleted ? "Confirmed" : "Ready to dial"}
            </span>
          )}
        </div>

        {/* Orb */}
        <div className="relative my-8 flex items-center justify-center">
          {isCallActive && (
            <>
              <span className="pointer-events-none absolute h-44 w-44 rounded-full bg-accent/15 animate-orb-breathe" />
              <span
                className="pointer-events-none absolute h-56 w-56 rounded-full border border-accent/20 animate-orb-breathe"
                style={{ animationDelay: "0.8s" }}
              />
            </>
          )}
          <button
            onClick={isCallActive ? handleEndCall : handleStartCall}
            disabled={isProcessing}
            aria-label={isCallActive ? "End call" : "Start call"}
            className={cn(
              "relative flex h-32 w-32 items-center justify-center rounded-full shadow-lg transition-spring focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background",
              callCompleted
                ? "bg-optimal text-primary-foreground"
                : isCallActive
                ? "bg-accent text-accent-foreground hover:bg-accent/90"
                : "bg-primary text-primary-foreground hover:scale-105 hover:bg-primary/95",
              isProcessing && "opacity-60 cursor-not-allowed"
            )}
          >
            {isProcessing ? (
              <Loader2 className="h-9 w-9 animate-spin" strokeWidth={1.6} />
            ) : callCompleted ? (
              <CheckCircle className="h-10 w-10" strokeWidth={1.5} />
            ) : isCallActive ? (
              <PhoneOff className="h-9 w-9" strokeWidth={1.5} />
            ) : (
              <Phone className="h-9 w-9" strokeWidth={1.5} />
            )}
          </button>
        </div>

        {/* Subtle waveform */}
        <div className="flex h-8 items-center justify-center gap-1.5">
          <AnimatePresence>
            {isRecording &&
              [...Array(13)].map((_, i) => (
                <motion.span
                  key={i}
                  initial={{ scaleY: 0.2, opacity: 0 }}
                  animate={{
                    opacity: isAISpeaking ? 0.95 : 0.45,
                    scaleY: [0.25, 0.35 + ((i * 5) % 9) * 0.08, 0.25],
                  }}
                  exit={{ scaleY: 0.1, opacity: 0 }}
                  transition={{
                    repeat: Infinity,
                    duration: 0.8 + (i % 3) * 0.15,
                    delay: i * 0.04,
                  }}
                  className={cn(
                    "h-7 w-[3px] origin-center rounded-full",
                    isAISpeaking ? "bg-primary" : "bg-accent"
                  )}
                />
              ))}
          </AnimatePresence>
        </div>

        <p className="mt-3 text-sm text-muted-foreground">
          {isProcessing
            ? "Ending call…"
            : isAISpeaking
            ? "Agent is speaking with hospital staff…"
            : isCallActive
            ? "Call active — tap the button to hang up"
            : "Tap to initiate the voice call"}
        </p>

        {/* Actions */}
        <div className="mt-8 flex items-center gap-4">
          <button
            onClick={isCallActive ? handleEndCall : handleStartCall}
            disabled={isProcessing}
            className={cn(
              "rounded-full px-6 py-2.5 text-xs font-medium tracking-wide transition-smooth",
              isCallActive
                ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                : "bg-primary text-primary-foreground hover:bg-primary/90"
            )}
          >
            {isCallActive ? "End call" : "Start call"}
          </button>
          <button
            onClick={() => navigate("/appointments")}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-smooth"
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Quiet bottom strip (no boxes) */}
      <div className="mx-auto w-full max-w-2xl border-t border-border pt-6 pb-2">
        <div className="flex flex-col justify-between gap-3 text-xs text-muted-foreground sm:flex-row">
          {AGENT_STEPS.map((step, i) => (
            <div key={step} className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-secondary font-tabular">
                0{i + 1}
              </span>
              <span>{step}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
