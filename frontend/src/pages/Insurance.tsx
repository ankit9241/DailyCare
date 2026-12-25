import { useState, useEffect, useRef } from "react";
import { Shield, Check, Mic, Square, Loader2, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

import { GeminiLiveAPI, GEMINI_LIVE_MODEL, getGeminiLiveEndpoint } from "@/utils/gemini-live-api";
import { AudioRecorder } from "@/utils/audio-recorder";
import { AudioStreamer } from "@/utils/audio-streamer";
import { SequentialCallRecorder } from "@/utils/sequential-call-recorder";

interface InsurancePlan {
  id: number;
  name: string;
  provider: string;
  coverage: string;
  premium: string;
  features: string[];
  match: number;
  idealFor: string;
}

const insurancePlans: InsurancePlan[] = [
  {
    id: 1,
    name: "Comprehensive Health Plus",
    provider: "Star Health",
    coverage: "₹10 Lakh",
    premium: "₹15,000 / yr",
    match: 95,
    idealFor: "Families needing zero room-rent caps & maternity cover",
    features: [
      "Cashless hospitalization at 14,000+ hospitals",
      "Pre & post hospitalization cover",
      "Day-care procedures included",
      "No room rent limit",
      "Maternity coverage after 2 years",
    ],
  },
  {
    id: 2,
    name: "Health Suraksha Gold",
    provider: "HDFC ERGO",
    coverage: "₹7.5 Lakh",
    premium: "₹12,500 / yr",
    match: 88,
    idealFor: "Small families & managing pre-existing conditions",
    features: [
      "10,000+ network hospitals",
      "Annual health check-up included",
      "Pre-existing disease cover after waiting period",
      "Restore benefit when sum insured is exhausted",
      "Ambulance charges covered",
    ],
  },
  {
    id: 3,
    name: "Complete Health Insurance",
    provider: "ICICI Lombard",
    coverage: "₹5 Lakh",
    premium: "₹9,000 / yr",
    match: 82,
    idealFor: "Young individuals & budget-first protection",
    features: [
      "Ambulance charges covered",
      "150+ day-care procedures",
      "Wellness benefits & coaching",
      "7,000+ network hospitals",
      "Domiciliary hospitalization included",
    ],
  },
];

export default function Insurance() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const [recommendedPlans] = useState<InsurancePlan[]>(insurancePlans);
  const [expandedPlanId, setExpandedPlanId] = useState<number | null>(1);

  const geminiAPIRef = useRef<any>(null);
  const audioRecorderRef = useRef<any>(null);
  const audioStreamerRef = useRef<any>(null);
  const callRecorderRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const initializedRef = useRef(false);

  const endpoint = getGeminiLiveEndpoint();
  const BACKEND_URL = "http://localhost:8000";

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isRecording) {
      interval = setInterval(() => {
        setElapsed((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  useEffect(() => {
    if (!endpoint) {
      const msg = "Missing VITE_GEMINI_API_KEY in frontend/.env";
      console.error(msg);
      toast.error(msg);
      return;
    }

    const systemInstruction = `You are a knowledgeable and friendly health insurance advisor helping users find the perfect insurance plan for themselves and their families.

AVAILABLE INSURANCE PLANS:
PLAN 1: Star Health - Comprehensive Health Plus (₹10 Lakh, ₹15,000/year) — best for families with higher coverage needs, no room rent limit, maternity after 2 years, 14,000+ hospitals.
PLAN 2: HDFC ERGO - Health Suraksha Gold (₹7.5 Lakh, ₹12,500/year) — best for small families and pre-existing conditions (2-3 yr waiting period), restore benefit, 10,000+ hospitals.
PLAN 3: ICICI Lombard - Complete Health Insurance (₹5 Lakh, ₹9,000/year) — best for young individuals and budget-conscious buyers, 150+ day-care procedures, 7,000+ hospitals.

Ask thoughtful questions about age, family members, pre-existing conditions, and budget. Recommend ONLY ONE plan as the best fit, be honest about waiting periods and trade-offs, and keep explanations clear and jargon-free.`;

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
      console.log("Gemini API setup complete");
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
  }, [endpoint]);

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

  const startRecording = async () => {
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

      setIsRecording(true);
      setElapsed(0);
      toast.success("Insurance advisor is listening");
    } catch (error: any) {
      console.error("Error starting recording:", error);
      toast.error("Error starting conversation: " + error.message);
    }
  };

  const stopRecording = async () => {
    setIsProcessing(true);
    let toastId: string | number | undefined;

    try {
      if (audioRecorderRef.current) {
        audioRecorderRef.current.stop();
        audioRecorderRef.current.off("data");
      }

      let recordingBlob: Blob | null = null;
      if (callRecorderRef.current && callRecorderRef.current.isCurrentlyRecording()) {
        recordingBlob = await callRecorderRef.current.stopRecording();
      }

      geminiAPIRef.current?.sendEndMessage();
      setIsRecording(false);

      if (recordingBlob) {
        toastId = toast.loading("Saving consultation...");
        const formData = new FormData();
        formData.append("file", recordingBlob, `insurance_consultation_${Date.now()}.wav`);

        const response = await fetch(`${BACKEND_URL}/upload-insurance-consultation`, {
          method: "POST",
          body: formData,
        });

        if (response.ok) {
          await response.json();
          toast.success("Consultation saved", { id: toastId });
        } else {
          toast.error("Failed to save consultation", { id: toastId });
        }
      }
    } catch (error: any) {
      console.error("Error ending consultation:", error);
      toast.error("Error ending consultation: " + error.message, { id: toastId });
    } finally {
      setIsProcessing(false);
      setElapsed(0);
    }
  };

  return (
    <div className="min-h-full px-6 py-7 sm:px-9 lg:px-12 lg:py-9">
      <div className="mx-auto max-w-6xl">
        {/* Header + Inline Voice Advisor Strip (No Box!) */}
        <motion.header
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col justify-between gap-6 border-b border-border pb-6 sm:flex-row sm:items-center"
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
              Coverage Guidance · Demo Plans
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
              Insurance advisor
            </h1>
            <p className="mt-1 max-w-lg text-sm text-muted-foreground">
              Speak with an advisor about your family, budget, and health history to narrow down the right plan.
            </p>
          </div>

          {/* Compact Orb Trigger */}
          <div className="flex shrink-0 items-center gap-5">
            <div className="text-right">
              <p className="text-xs font-medium text-foreground">
                {isProcessing
                  ? "Saving…"
                  : isAISpeaking
                  ? "Advisor speaking"
                  : isRecording
                  ? "Listening"
                  : "Voice advisor"}
              </p>
              <p className="mt-0.5 font-mono text-xs text-muted-foreground font-tabular">
                {isRecording ? formatTime(elapsed) : "Tap to consult"}
              </p>
            </div>
            <div className="relative flex items-center justify-center">
              {isRecording && (
                <span className="pointer-events-none absolute h-20 w-20 rounded-full bg-accent/20 animate-orb-breathe" />
              )}
              <button
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isProcessing}
                aria-label={isRecording ? "Stop consultation" : "Start insurance consultation"}
                className={cn(
                  "relative flex h-16 w-16 items-center justify-center rounded-full shadow-md transition-spring focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background",
                  isRecording
                    ? "bg-accent text-accent-foreground hover:bg-accent/90"
                    : "bg-primary text-primary-foreground hover:scale-105 hover:bg-primary/95",
                  isProcessing && "opacity-60 cursor-not-allowed"
                )}
              >
                {isProcessing ? (
                  <Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.7} />
                ) : isRecording ? (
                  <Square className="h-5 w-5 fill-current" />
                ) : (
                  <Mic className="h-6 w-6" strokeWidth={1.6} />
                )}
              </button>
            </div>
          </div>
        </motion.header>

        {/* Quiet Waveform when live */}
        <AnimatePresence>
          {isRecording && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-b border-border"
            >
              <div className="flex h-12 items-center justify-center gap-1.5">
                {[...Array(14)].map((_, i) => (
                  <motion.span
                    key={i}
                    animate={{
                      scaleY: [0.25, 0.35 + ((i * 3) % 8) * 0.08, 0.25],
                      opacity: isAISpeaking ? 0.9 : 0.45,
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 0.75 + (i % 3) * 0.14,
                      delay: i * 0.04,
                    }}
                    className={cn(
                      "h-6 w-[3px] origin-center rounded-full",
                      isAISpeaking ? "bg-primary" : "bg-accent"
                    )}
                  />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Plan Comparison (Open Hairline Accordions — No Cards!) */}
        <section className="mt-7">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            Compare plans
          </p>

          <div className="divide-y divide-border border-b border-border">
            {recommendedPlans.map((plan) => {
              const expanded = expandedPlanId === plan.id;
              return (
                <div key={plan.id} className="py-5">
                  <button
                    onClick={() => setExpandedPlanId(expanded ? null : plan.id)}
                    aria-expanded={expanded}
                    className="flex w-full items-start justify-between gap-4 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Shield className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.7} />
                        <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-foreground">
                          {plan.name}
                        </h3>
                        <span className="rounded-full bg-optimal-soft px-2.5 py-0.5 font-mono text-[11px] font-medium text-optimal font-tabular">
                          {plan.match}% match
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {plan.provider} — {plan.idealFor}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-6">
                      <div className="hidden text-right sm:block">
                        <p className="font-mono text-sm font-medium text-foreground font-tabular">
                          {plan.coverage}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground font-tabular">
                          {plan.premium}
                        </p>
                      </div>
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 text-muted-foreground transition-smooth",
                          expanded && "rotate-180 text-foreground"
                        )}
                      />
                    </div>
                  </button>

                  {/* Mobile figures */}
                  <div className="mt-3 flex gap-6 font-mono text-xs text-muted-foreground font-tabular sm:hidden">
                    <span>
                      Cover <strong className="text-foreground">{plan.coverage}</strong>
                    </span>
                    <span>
                      Premium <strong className="text-foreground">{plan.premium}</strong>
                    </span>
                  </div>

                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="mt-5 flex flex-col justify-between gap-6 border-t border-border/60 pt-5 sm:flex-row sm:items-end">
                          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-x-8">
                            {plan.features.map((feature, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-2.5 text-[13.5px] text-foreground/85"
                              >
                                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={2.2} />
                                <span>{feature}</span>
                              </li>
                            ))}
                          </ul>

                          <button
                            onClick={() => toast.success(`Requesting details for ${plan.name}`)}
                            className="shrink-0 self-start rounded-full bg-primary px-5 py-2.5 text-xs font-medium tracking-wide text-primary-foreground transition-smooth hover:bg-primary/90 sm:self-end"
                          >
                            Request details
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
