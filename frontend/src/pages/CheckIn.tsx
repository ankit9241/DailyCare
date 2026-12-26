import { useState, useEffect, useRef } from "react";
import { ArrowRight, AudioLines, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { VoiceButton, VoiceStatus } from "@/components/VoiceControls";

import { GeminiLiveAPI, GEMINI_LIVE_MODEL, getGeminiLiveEndpoint } from "@/utils/gemini-live-api";
import { AudioRecorder } from "@/utils/audio-recorder";
import { useVoicePlayback, formatTime } from "@/hooks/use-voice-playback";
import { SequentialCallRecorder } from "@/utils/sequential-call-recorder";

const topics = [
  {
    label: "Physical health",
    detail: "Symptoms, pain or changes in how your body feels.",
    prompts: ["What feels different this week?", "When did you first notice it?", "Has it changed what you can do each day?"],
  },
  {
    label: "Sleep & energy",
    detail: "Sleep quality, tiredness and your daily energy levels.",
    prompts: ["How well have you been sleeping?", "Do you feel rested when you wake up?", "When do you feel most tired?"],
  },
  {
    label: "Medications",
    detail: "New medicines, missed doses or possible side effects.",
    prompts: ["Have any of your medicines changed?", "Was it hard to take any doses on time?", "Have you noticed any side effects?"],
  },
  {
    label: "Mood & stress",
    detail: "How you’ve been feeling and what’s on your mind.",
    prompts: ["How would you describe your mood this week?", "What has been on your mind?", "What helped you feel better?"],
  },
];

export default function CheckIn() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const { isAISpeaking, callRecorderRef, ensureAudioInitialized, playAudio, interrupt, complete, dispose } = useVoicePlayback();

  const geminiAPIRef = useRef<InstanceType<typeof GeminiLiveAPI> | null>(null);
  const audioRecorderRef = useRef<InstanceType<typeof AudioRecorder> | null>(null);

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
    if (!endpoint) return;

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

    geminiAPIRef.current.onAudioData = playAudio;
    geminiAPIRef.current.onInterrupted = interrupt;

    geminiAPIRef.current.onToolCall = async (toolCall: { name: string; call_id: string; arguments: { query: string } }) => {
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
  }, [endpoint, playAudio, interrupt, complete, dispose]);

  const handleStartRecording = async () => {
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

      setIsRecording(true);
      setElapsed(0);
    } catch (error) {
      console.error("Error starting recording:", error);
      audioRecorderRef.current?.stop();
      callRecorderRef.current?.cleanup?.();
      toast.error("Could not start audio. Allow microphone access and try again.");
    }
  };

  const handleStopRecording = async () => {
    setIsProcessing(true);
    interrupt();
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
    } catch (error) {
      console.error("Error ending check-in:", error);
      toast.error("Unable to finish the check-in. Please try again.", { id: toastId });
    } finally {
      callRecorderRef.current?.cleanup?.();
      setIsRecording(false);
      setIsProcessing(false);
    }
  };

  return (
    <div className="page w-[90vw] h-[85vh] flex justify-center items-center">
      <section className="lake w-[90vw]">
        <div className="lake-copy">
          <p className="flex items-center gap-2 text-[.8rem] font-bold uppercase tracking-[.12em] text-primary">
            <AudioLines size={22} /> Weekly check-in
          </p>
          <h1 className="mt-4">How are you<br />feeling today?</h1>
          <div className="mt-4 min-h-[3.25rem] max-w-[24rem] leading-relaxed text-[#3c526f]">
            {isRecording ? <VoiceStatus speaking={isAISpeaking} time={formatTime(elapsed)} />
              : "Talk about your week with your AI health assistant in English or Hindi."}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            <VoiceButton recording={isRecording} processing={isProcessing} start={handleStartRecording} stop={handleStopRecording} label="Start check-in" />
            <Link to="/summaries" className="quiet min-h-[3.15rem] border-primary/15 bg-white/80 text-[#243f64] hover:bg-white">
              Past check-ins
            </Link>
          </div>
        </div>
      </section>

      {/* <section className="mt-7 md:mt-9" aria-labelledby="topics-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3">
          <h2 id="topics-heading" className="text-[1.4rem]">What to talk about</h2>
          <Link to="/summaries" className="text-link hidden sm:inline-flex">Past check-ins</Link>
        </div>
        <div className="topic-grid grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          {topics.map(({ label, detail, prompts }) => (
            <Dialog key={label}>
              <DialogTrigger className="panel group flex flex-col p-4 text-left transition-smooth hover:-translate-y-0.5 hover:border-primary-light hover:shadow-md sm:p-[1.35rem]">
                <span className="mb-2 flex w-full items-center justify-between gap-2">
                  <span className="text-[1.075rem] font-semibold tracking-tight">{label}</span>
                  <Plus size={18} className="shrink-0 text-muted-foreground transition-smooth group-hover:rotate-90 group-hover:text-primary" />
                </span>
                <span className="text-[.925rem] leading-relaxed text-muted-foreground">{detail}</span>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{label}</DialogTitle>
                  <DialogDescription>Questions to consider during your check-in</DialogDescription>
                </DialogHeader>
                <ul className="list-disc space-y-3 pl-5 marker:text-primary">
                  {prompts.map(prompt => <li key={prompt}>{prompt}</li>)}
                </ul>
              </DialogContent>
            </Dialog>
          ))}
        </div>
        <Link to="/summaries" className="text-link mt-3 sm:hidden">View past check-ins <ArrowRight /></Link>
      </section> */}
    </div>
  );
}
