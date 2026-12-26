import { AudioLines, CalendarDays, FileText, ShieldCheck, Upload } from "lucide-react";

export const navigation = [
  { name: "Check-in", href: "/", icon: AudioLines },
  { name: "Upload", href: "/upload", icon: Upload },
  { name: "Summaries", href: "/summaries", icon: FileText },
  { name: "Appointments", href: "/appointments", icon: CalendarDays },
  { name: "Insurance", href: "/insurance", icon: ShieldCheck },
];
