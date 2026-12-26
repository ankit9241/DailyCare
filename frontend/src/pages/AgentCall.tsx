import { useState, useEffect, useRef } from "react";
import { CheckCircle, Loader2, ArrowLeft, Hospital, Info, PhoneCall } from "lucide-react";
import { VoiceButton, VoiceStatus } from "@/components/VoiceControls";
import { toast } from "sonner";
import { useLocation, useNavigate } from "react-router-dom";

import { GeminiLiveAPI, GEMINI_LIVE_MODEL, getGeminiLiveEndpoint } from "@/utils/gemini-live-api";
import { AudioRecorder } from "@/utils/audio-recorder";
import { useVoicePlayback, formatTime } from "@/hooks/use-voice-playback";
import { SequentialCallRecorder } from "@/utils/sequential-call-recorder";

interface ToolCall {
  name?: string;
  id?: string;
  call_id?: string;
  args?: Record<string, string>;
  arguments?: Record<string, string>;
  functionCalls?: ToolCall[];
}

export default function AgentCall() {
  const location = useLocation();
  const navigate = useNavigate();
  const hospital = location.state?.hospital;

  const [isCallActive, setIsCallActive] = useState(false);
  const [callCompleted, setCallCompleted] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const { isAISpeaking, callRecorderRef, ensureAudioInitialized, playAudio, interrupt, complete, dispose } = useVoicePlayback();
  const [patientContext, setPatientContext] = useState<string>("");
  const [isLoadingContext, setIsLoadingContext] = useState(true);

  const geminiAPIRef = useRef<InstanceType<typeof GeminiLiveAPI> | null>(null);
  const audioRecorderRef = useRef<InstanceType<typeof AudioRecorder> | null>(null);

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
          console.log(`Patient medical context loaded (${data.context.length} chars)`);
        } else {
          console.warn("Could not load patient context, agent will use tool calls");
          setPatientContext("");
        }
      } catch (error) {
        console.error("Error loading patient context:", error);
        setPatientContext("");
      } finally {
        setIsLoadingContext(false);
      }
    };

    if (hospital) loadPatientContext();
  }, [hospital]);

  // Initialize Gemini API - waits for patient context to load
  useEffect(() => {
    if (!hospital) {
      return;
    }

    if (isLoadingContext) {
      return;
    }

    if (!endpoint) return;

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

    const systemInstruction = `You are a professional AI assistant calling a hospital on behalf of a patient to book a medical appointment. You are speaking directly to hospital staff. Start with Hindi language.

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
      tools: [
        {
          functionDeclarations: [
            {
              name: "getMedicalHistory",
              description:
                "Fetch additional patient medical history from the database if needed beyond the pre-loaded context.",
              parameters: {
                type: "object",
                properties: {
                  query: {
                    type: "string",
                    description: "What medical information to search for",
                  },
                },
                required: ["query"],
              },
            },
            {
              name: "sendEmail",
              description:
                "Send the patient's latest medical report PDF to the hospital's email address after receiving explicit confirmation.",
              parameters: {
                type: "object",
                properties: {
                  to: {
                    type: "string",
                    description: "Hospital recipient email address",
                  },
                  subject: {
                    type: "string",
                    description: "Email subject line",
                  },
                  body: {
                    type: "string",
                    description: "Email body including confirmed appointment details",
                  },
                },
                required: ["to", "subject", "body"],
              },
            },
          ],
        },
      ],
    };

    geminiAPIRef.current = new GeminiLiveAPI(endpoint, true, customSetupConfig);

    geminiAPIRef.current.onSetupComplete = () => {
      console.log("Gemini API setup complete - live conversation ready");
    };

    geminiAPIRef.current.onAudioData = playAudio;
    geminiAPIRef.current.onInterrupted = interrupt;

    geminiAPIRef.current.onToolCall = async (toolCall: ToolCall) => {
      let functionCalls: ToolCall[] = [];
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
        const callId = funcCall.id || funcCall.call_id;

        if (toolName === "getMedicalHistory") {
          try {
            const response = await fetch(`${BACKEND_URL}/appointments/get-medical-history`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ query: toolArgs.query || "summary" }),
            });
            const data = await response.json();
            geminiAPIRef.current?.sendToolResult(
              callId,
              data.success
                ? { result: data.data || data.summary || "Medical history retrieved." }
                : { error: data.detail || "Unable to fetch medical history." },
              toolName
            );
          } catch (error) {
            console.error("Medical history error:", error);
            geminiAPIRef.current?.sendToolResult(
              callId,
              { error: "Unable to fetch medical history right now." },
              toolName
            );
          }
        } else if (toolName === "sendEmail") {
          const { to, subject, body } = toolArgs;
          try {
            const response = await fetch(`${BACKEND_URL}/appointments/send-email`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ to, subject, body }),
            });
            const data = await response.json();

            if (response.ok && data.success) {
              toast.success(`Email sent to ${data.to}`);
              appointmentDetailsRef.current.confirmed = true;
              appointmentDetailsRef.current.hospitalEmail = data.to;
              setCallCompleted(true);
              geminiAPIRef.current?.sendToolResult(
                callId,
                {
                  success: true,
                  message: `Medical report PDF sent successfully to ${data.to}.`,
                },
                toolName
              );
            } else {
              const errMsg = data.detail || data.error || "Unknown error";
              toast.error(`Failed to send email: ${errMsg}`);
              geminiAPIRef.current?.sendToolResult(
                callId,
                { success: false, error: errMsg },
                toolName
              );
            }
          } catch (error) {
            console.error("Email error:", error);
            toast.error("Unable to send email at this time.");
            geminiAPIRef.current?.sendToolResult(
              callId,
              { success: false, error: "Network error while sending email." },
              toolName
            );
          }
        }
      }
    };

    geminiAPIRef.current.onTurnComplete = complete;

    geminiAPIRef.current.onError = (message: string) => {
      console.error("Gemini API error:", message);
      if (audioRecorderRef.current?.recording) toast.error("Voice connection interrupted. Please finish and try again.");
    };

    return () => {
      if (geminiAPIRef.current?.ws) {
        geminiAPIRef.current.ws.close();
      }
      if (audioRecorderRef.current) {
        audioRecorderRef.current.stop();
      }
      dispose();
    };
  }, [hospital, patientContext, isLoadingContext, endpoint, playAudio, interrupt, complete, dispose]);

  const handleStartCall = async () => {
    if (!hospital) {
      toast.error("No hospital information available");
      return;
    }

    try {
      await ensureAudioInitialized();
      interrupt();

      if (geminiAPIRef.current?.ws?.readyState !== WebSocket.OPEN) {
        toast.error("Voice service unavailable. Check your connection and try again.");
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
      const userStream = audioRecorderRef.current.stream;
      await callRecorderRef.current.startRecording(userStream);

      setIsCallActive(true);
      setIsRecording(true);
      setCallCompleted(false);
      setElapsed(0);
      appointmentDetailsRef.current = { confirmed: false };

      const startLiveConversation = () => {
        if (!audioRecorderRef.current?.recording) return;
        if (geminiAPIRef.current?.ws.readyState === WebSocket.OPEN) {
          geminiAPIRef.current.sendTextMessage(
            "Start the call now. You already have the patient's complete medical profile in your context. Introduce yourself to the hospital staff and explain the appointment need using the patient medical data you have."
          );
        } else {
          setTimeout(startLiveConversation, 200);
        }
      };

      setTimeout(startLiveConversation, 1500);
    } catch (error) {
      console.error("Error starting call:", error);
      audioRecorderRef.current?.stop();
      callRecorderRef.current?.cleanup?.();
      toast.error("Could not start audio. Allow microphone access and try again.");
    }
  };

  const handleEndCall = async () => {
    setIsProcessing(true);
    interrupt();
    try {
      if (audioRecorderRef.current) {
        audioRecorderRef.current.stop();
        audioRecorderRef.current.off("data");
      }

      if (callRecorderRef.current && callRecorderRef.current.isCurrentlyRecording()) {
        await callRecorderRef.current.stopRecording();
      }
      callRecorderRef.current?.cleanup?.();

      geminiAPIRef.current?.sendEndMessage();
      setIsRecording(false);
      setIsCallActive(false);

      const appointmentDetails = appointmentDetailsRef.current;
      if (appointmentDetails.confirmed && appointmentDetails.hospitalEmail) {
        toast.success("Call completed and report sent");
      } else {
        toast.info("Call ended");
      }
    } catch (error) {
      console.error("Error ending call:", error);
      toast.error("Unable to finish the call. Please try again.");
    } finally {
      setIsCallActive(false);
      setIsRecording(false);
      setIsProcessing(false);
    }
  };

  return (
    <div className="page max-w-[820px]">
      <button onClick={() => navigate("/appointments")} className="text-link mb-3"><ArrowLeft /> All hospitals</button>
      {!hospital ? (
        <section className="panel flex flex-col items-center gap-4 px-5 py-14 text-center">
          <span className="tile-icon"><Hospital /></span>
          <h1 className="text-4xl">Choose a hospital first</h1>
          <p className="hint">Select a hospital in Appointments to prepare your call.</p>
          <button className="action" onClick={() => navigate("/appointments")}>View hospitals</button>
        </section>
      ) : (
        <section className="panel overflow-hidden">
          <div className="bg-primary-lighter px-5 py-7 text-center sm:py-10">
            <p className="mb-3 font-semibold text-primary">Appointment call</p>
            <h1 className="text-3xl sm:text-4xl">{hospital.name}</h1>
            <p className="hint mt-3">{hospital.address} · {hospital.phone}</p>
          </div>
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 px-5 py-8 text-center sm:p-10">
            {isLoadingContext ? <p role="status" className="flex items-center gap-3"><Loader2 className="animate-spin" /> Preparing your medical history…</p> : (
              <>
                {isRecording ? <VoiceStatus speaking={isAISpeaking} time={formatTime(elapsed)} />
                  : callCompleted ? <p className="flex items-center gap-2 font-semibold text-optimal"><CheckCircle /> Report sent</p>
                    : <p className="flex items-center gap-2 font-semibold text-primary"><PhoneCall /> Browser simulation</p>}
                <p className="hint">The AI assistant uses your medical history to discuss a time slot. This simulation does not dial the hospital or reserve an appointment.</p>
                <p className="notice text-left"><Info />Confirming an email address during this conversation can send your actual medical report to that address.</p>
                <VoiceButton recording={isCallActive} processing={isProcessing} call start={handleStartCall} stop={handleEndCall}
                  label={callCompleted ? "Start another call" : "Start simulated call"} />
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
