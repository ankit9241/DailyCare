import { useCallback, useRef, useState } from "react";
import { AudioStreamer } from "@/utils/audio-streamer";
import { SequentialCallRecorder } from "@/utils/sequential-call-recorder";

// All three voice screens use the same playback and recording status.
export function useVoicePlayback() {
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const callRecorderRef = useRef<SequentialCallRecorder | null>(null);
  const stream = useRef<InstanceType<typeof AudioStreamer> | null>(null);
  const context = useRef<AudioContext | null>(null);

  const ensureAudioInitialized = useCallback(async () => {
    if (!context.current) {
      const AudioEngine = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      context.current = new AudioEngine({ sampleRate: 24000 });
      stream.current = new AudioStreamer(context.current);
      stream.current.onComplete = () => {
        if (!stream.current?.isPlaying) setIsAISpeaking(false);
      };
    }
    if (context.current.state === "suspended") await context.current.resume();
  }, []);

  const playAudio = useCallback(async (base64: string) => {
    if (!stream.current || !callRecorderRef.current?.isCurrentlyRecording()) return;
    try {
      const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
      callRecorderRef.current.addAIAudio(bytes);
      setIsAISpeaking(true);
      stream.current.addPCM16(bytes);
      await stream.current.resume();
    } catch (error) {
      setIsAISpeaking(false);
      console.error("Audio playback failed", error);
    }
  }, []);

  const interrupt = useCallback(() => {
    setIsAISpeaking(false);
    if (stream.current?.isPlaying) stream.current.stop();
  }, []);

  const complete = useCallback(() => stream.current?.complete(), []);

  const dispose = useCallback(() => {
    void callRecorderRef.current?.cleanup();
    callRecorderRef.current = null;
    stream.current?.stop();
    stream.current = null;
    void context.current?.close();
    context.current = null;
  }, []);

  return { isAISpeaking, callRecorderRef, ensureAudioInitialized, playAudio, interrupt, complete, dispose };
}

export function formatTime(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, "0")).join(":");
}
