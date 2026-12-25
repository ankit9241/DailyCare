import { useState, useEffect, useRef } from "react";
import { Mic, Square, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

import { GeminiLiveAPI, GEMINI_LIVE_MODEL, getGeminiLiveEndpoint } from "@/utils/gemini-live-api";
import { AudioRecorder } from "@/utils/audio-recorder";
import { AudioStreamer } from "@/utils/audio-streamer";
import { SequentialCallRecorder } from "@/utils/sequential-call-recorder";

const CONVERSATION_TOPICS = [
  { label: "Physical state", detail: "Symptoms, discomfort, or subtle shifts this week" },
  { label: "Rest & energy", detail: "Sleep depth, fatigue patterns, and daily rhythm" },
  { label: "Medications", detail: "Adherence, timing, or any side effects noticed" },
  { label: "Mental clarity", detail: "Mood, stress load, and emotional wellbeing" },
];

export default function CheckIn() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [isAISpeaking, setIsAISpeaking] = useState(false);

  const geminiAPIRef = useRef<any>(null);
  const audioRecorderRef = useRef<any>(null);
  const audioStreamerRef = useRef<any>(null);
  const callRecorderRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const initializedRef = useRef(false);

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

  // Initialize Gemini API
  useEffect(() => {
    if (!endpoint) {
      const msg = "Missing VITE_GEMINI_API_KEY in frontend/.env";
      console.error(msg);
      toast.error(msg);
      return;
    }

    const systemInstruction = `You are a compassionate and empathetic health assistant conducting a weekly check-in with a patient.

YOUR ROLE:
- You are a caring healthcare companion who checks in with patients about their weekly health and wellbeing
- You listen actively and ask thoughtful follow-up questions
- You show genuine concern and empathy for their health concerns
- You help patients reflect on their physical and mental health over the past week

CONVERSATION STYLE:
- Speak naturally and conversationally in English or Hindi if asked
- Ask open-ended questions to encourage detailed responses
- Show empathy and understanding for their concerns
- Acknowledge their feelings and experiences
- Be warm, friendly, and professional

KEY AREAS TO EXPLORE:
1. Physical Health: Ask about symptoms, pain, energy levels, sleep quality
2. Mental Wellbeing: Inquire about mood, stress levels, emotional state
3. Medications: Check if they've taken medications as prescribed
4. Lifestyle: Ask about diet, exercise, and daily activities
5. Concerns: Listen to any specific health worries they may have

IMPORTANT GUIDELINES:
- Start with a warm greeting and ask how their week has been
- Listen more than you speak - let them share their experiences
- Ask follow-up questions based on what they tell you
- Use the searchMedicalKnowledge tool when they mention specific symptoms or conditions
- Use the searchUserHistory tool to reference their past check-ins, reports, or prescriptions
- Provide supportive, non-judgmental responses
- Never provide definitive medical diagnoses - always recommend consulting their doctor for serious concerns
- Keep the conversation flowing naturally, like talking to a trusted healthcare friend

Begin by warmly greeting the user and asking them how their week has been health-wise.`;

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
              voice_name: "Aoede",
            },
          },
        },
      },
      tools: [
        {
          functionDeclarations: [
            {
              name: "searchMedicalKnowledge",
              description: "Search medical knowledge base for information about symptoms, conditions, medications, or treatments. Use this when the user mentions specific health concerns.",
              parameters: {
                type: "object",
                properties: {
                  query: {
                    type: "string",
                    description: "The medical query or symptom to search for",
                  },
                },
                required: ["query"],
              },
            },
            {
              name: "searchUserHistory",
              description: "Search the user's health history including past check-ins, medical reports, prescriptions, and summaries. Use this to provide personalized context.",
              parameters: {
                type: "object",
                properties: {
                  query: {
                    type: "string",
                    description: "What to search for in the user's history",
                  },
                },
                required: ["query"],
              },
            },
          ],
        },
      ],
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
      console.log("AI interrupted");
      setIsAISpeaking(false);
      audioStreamerRef.current?.stop();
    };

    geminiAPIRef.current.onToolCall = async (toolCall: any) => {
      console.log("Tool call received:", toolCall);

      if (toolCall.name === "searchMedicalKnowledge") {
        const query = toolCall.arguments.query;
        try {
          const response = await fetch(`${BACKEND_URL}/medical-search`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query }),
          });
          const data = await response.json();
          geminiAPIRef.current.sendToolResult(toolCall.call_id, {
            result: data.answer || "No relevant medical information found.",
          });
        } catch (error) {
          console.error("Medical search error:", error);
          geminiAPIRef.current.sendToolResult(toolCall.call_id, {
            result: "Unable to search medical knowledge at this time.",
          });
        }
      } else if (toolCall.name === "searchUserHistory") {
        const query = toolCall.arguments.query;
        try {
          const response = await fetch(`${BACKEND_URL}/user-history-search`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query }),
          });
          const data = await response.json();
          geminiAPIRef.current.sendToolResult(toolCall.call_id, {
            result: data.answer || "No relevant history found.",
          });
        } catch (error) {
          console.error("User history search error:", error);
          geminiAPIRef.current.sendToolResult(toolCall.call_id, {
            result: "Unable to search user history at this time.",
          });
        }
      }
    };

    geminiAPIRef.current.onTurnComplete = () => {
      console.log("AI finished speaking");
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

  const handleStartRecording = async () => {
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
      toast.success("Check-in started — listening");
    } catch (error: any) {
      console.error("Error starting recording:", error);
      toast.error("Error starting check-in: " + error.message);
    }
  };

  const handleStopRecording = async () => {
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
        toastId = toast.loading("Saving your check-in...");
        const formData = new FormData();
        formData.append("file", recordingBlob, `checkin_${Date.now()}.wav`);

        const response = await fetch(`${BACKEND_URL}/upload-checkin`, {
          method: "POST",
          body: formData,
        });

        if (response.ok) {
          await response.json();
          toast.success("Check-in saved successfully", { id: toastId });
        } else {
          toast.error("Failed to save check-in", { id: toastId });
        }
      }
    } catch (error: any) {
      console.error("Error ending check-in:", error);
      toast.error("Error ending check-in: " + error.message, { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-full px-6 py-7 sm:px-9 lg:px-12 lg:py-9">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <motion.header
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="border-b border-border pb-6"
        >
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Voice Check-In · English &amp; Hindi
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
              How are you feeling today?
            </h1>
            <p className="text-sm text-muted-foreground">
              Natural two-way conversation · saved automatically on stop
            </p>
          </div>
        </motion.header>

        {/* Balanced 2-Column Studio (Zero dead vertical space) */}
        <div className="mt-8 grid grid-cols-1 items-start gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
          {/* Left — Voice Orb Stage */}
          <div className="flex flex-col items-center rounded-2xl bg-card/75 px-6 py-10 sm:py-12">
            {/* Status / Timer */}
            <div className="mb-7 flex h-8 items-center justify-center">
              <AnimatePresence mode="wait">
                {isRecording ? (
                  <motion.div
                    key="timer"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className="flex items-center gap-2.5"
                  >
                    <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
                    <span className="font-mono text-2xl font-medium tracking-tight text-foreground font-tabular">
                      {formatTime(elapsed)}
                    </span>
                  </motion.div>
                ) : (
                  <motion.span
                    key="ready"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground"
                  >
                    {isProcessing ? "Saving session" : "Ready when you are"}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>

            {/* Interactive Orb */}
            <div className="relative flex items-center justify-center">
              {isRecording && (
                <>
                  <span className="pointer-events-none absolute h-40 w-40 rounded-full bg-accent/15 animate-orb-breathe" />
                  <span
                    className="pointer-events-none absolute h-52 w-52 rounded-full border border-accent/20 animate-orb-breathe"
                    style={{ animationDelay: "0.7s" }}
                  />
                </>
              )}
              {!isRecording && !isProcessing && (
                <span className="pointer-events-none absolute h-36 w-36 rounded-full border border-primary/12" />
              )}

              <button
                onClick={isRecording ? handleStopRecording : handleStartRecording}
                disabled={isProcessing}
                aria-label={isRecording ? "Stop check-in" : "Start voice check-in"}
                className={cn(
                  "relative flex h-28 w-28 items-center justify-center rounded-full shadow-lg transition-spring focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background",
                  isRecording
                    ? "bg-accent text-accent-foreground hover:bg-accent/90 scale-[1.03]"
                    : "bg-primary text-primary-foreground hover:scale-105 hover:bg-primary/95",
                  isProcessing && "opacity-60 cursor-not-allowed scale-100"
                )}
              >
                {isProcessing ? (
                  <Loader2 className="h-8 w-8 animate-spin" strokeWidth={1.6} />
                ) : isRecording ? (
                  <Square className="h-7 w-7 fill-current" strokeWidth={1.5} />
                ) : (
                  <Mic className="h-8 w-8" strokeWidth={1.6} />
                )}
              </button>
            </div>

            {/* Minimal Waveform */}
            <div className="mt-8 flex h-9 items-center justify-center gap-1.5">
              <AnimatePresence>
                {isRecording &&
                  [...Array(13)].map((_, i) => (
                    <motion.span
                      key={i}
                      initial={{ scaleY: 0.2, opacity: 0 }}
                      animate={{
                        opacity: isAISpeaking ? 0.95 : 0.45,
                        scaleY: [0.25, 0.35 + ((i * 7) % 10) * 0.08, 0.25],
                      }}
                      exit={{ scaleY: 0.1, opacity: 0 }}
                      transition={{
                        repeat: Infinity,
                        duration: 0.85 + (i % 3) * 0.15,
                        delay: i * 0.04,
                        ease: "easeInOut",
                      }}
                      className={cn(
                        "h-7 w-[3px] origin-center rounded-full transition-colors",
                        isAISpeaking ? "bg-primary" : "bg-accent"
                      )}
                    />
                  ))}
              </AnimatePresence>
            </div>

            <p className="mt-1 text-center text-sm font-medium text-foreground">
              {isProcessing
                ? "Transcribing and summarizing…"
                : isAISpeaking
                ? "Assistant is speaking"
                : isRecording
                ? "Listening — tap to finish & save"
                : "Tap the orb to start speaking"}
            </p>
            <p className="mt-1 text-center text-xs text-muted-foreground">
              {isAISpeaking
                ? "Interrupt naturally at any time"
                : "Speak freely about your symptoms, rest, or mood"}
            </p>
          </div>

          {/* Right — Hairline Topic Guide & Session Info */}
          <section className="flex flex-col">
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              What we can talk through
            </p>
            <div className="divide-y divide-border border-y border-border">
              {CONVERSATION_TOPICS.map((topic, idx) => (
                <div key={topic.label} className="flex items-baseline gap-4 py-4">
                  <span className="font-mono text-[11px] text-secondary font-tabular">
                    0{idx + 1}
                  </span>
                  <div>
                    <p className="text-[14px] font-semibold text-foreground">
                      {topic.label}
                    </p>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                      {topic.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 border-l-2 border-primary/40 pl-4">
              <p className="text-xs font-semibold text-foreground">
                How it works
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                Your session runs over live audio for instant replies. When you stop, the recording is transcribed with speaker separation and distilled into mood, symptoms, energy, and insights in Summaries.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
