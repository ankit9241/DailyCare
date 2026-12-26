import { useState } from "react";
import { Loader2, Mic, Phone, PhoneOff, Square } from "lucide-react";

interface VoiceProps {
  recording: boolean;
  processing: boolean;
  call?: boolean;
}

export function VoiceButton({ recording, processing, call, start, stop, label }: VoiceProps & {
  start: () => Promise<void>;
  stop: () => Promise<void>;
  label: string;
}) {
  const [starting, setStarting] = useState(false);
  async function begin() {
    setStarting(true);
    try { await start(); }
    finally { setStarting(false); }
  }
  const Icon = processing || starting ? Loader2 : call ? (recording ? PhoneOff : Phone) : recording ? Square : Mic;
  return (
    <button type="button" className={recording ? "action stop" : "action"} disabled={processing || starting}
      onClick={recording ? stop : begin}>
      <Icon className={processing || starting ? "animate-spin" : ""} />
      {starting ? "Starting…" : processing ? (call ? "Ending…" : "Saving…") : recording ? (call ? "End call" : "Finish & save") : label}
    </button>
  );
}

export function VoiceStatus({ speaking, time }: { speaking: boolean; time: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-3 font-medium">
      <span aria-hidden="true" className="wave">
        {Array.from({ length: 9 }, (_, i) => <i key={i} style={{ animationDelay: i * -0.14 + "s" }} />)}
      </span>
      <span role="status">{speaking ? "AI speaking" : "Listening"}</span>
      <span className="font-tabular">{time}</span>
    </span>
  );
}
