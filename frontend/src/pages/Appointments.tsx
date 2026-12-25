import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, Phone, Star, ArrowUpRight, Navigation } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

interface Hospital {
  id: number;
  name: string;
  address: string;
  distance: string;
  rating: number;
  specialties: string[];
  phone: string;
  availability: "immediate" | "today" | "tomorrow";
  pin: { x: number; y: number };
}

const hospitals: Hospital[] = [
  {
    id: 1,
    name: "Apollo Multispecialty Hospital",
    address: "123 MG Road, Bangalore",
    distance: "1.2 km",
    rating: 4.8,
    specialties: ["Cardiology", "Neurology", "Orthopedics"],
    phone: "+91 80 1234 5678",
    availability: "immediate",
    pin: { x: 230, y: 155 },
  },
  {
    id: 2,
    name: "Manipal Hospital",
    address: "456 HAL Airport Road, Bangalore",
    distance: "2.5 km",
    rating: 4.6,
    specialties: ["General Medicine", "Pediatrics", "ENT"],
    phone: "+91 80 2345 6789",
    availability: "today",
    pin: { x: 355, y: 235 },
  },
  {
    id: 3,
    name: "Fortis Hospital",
    address: "789 Bannerghatta Road, Bangalore",
    distance: "3.8 km",
    rating: 4.7,
    specialties: ["Oncology", "Gastroenterology", "Nephrology"],
    phone: "+91 80 3456 7890",
    availability: "tomorrow",
    pin: { x: 165, y: 315 },
  },
];

const availabilityMeta: Record<Hospital["availability"], { label: string; className: string }> = {
  immediate: { label: "Available now", className: "bg-optimal-soft text-optimal" },
  today: { label: "Today", className: "bg-watch-soft text-watch" },
  tomorrow: { label: "Tomorrow", className: "bg-muted text-muted-foreground" },
};

export default function Appointments() {
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<number>(hospitals[0].id);

  const handleBookAppointment = (hospital: Hospital) => {
    navigate("/agent-call", { state: { hospital } });
  };

  return (
    <div className="flex min-h-full flex-col lg:h-full lg:flex-row">
      {/* Left — Quiet Architectural Map */}
      <div className="relative h-72 w-full shrink-0 overflow-hidden border-b border-border bg-[#EFECE3] lg:h-full lg:w-[46%] lg:border-b-0 lg:border-r">
        <svg
          viewBox="0 0 500 460"
          className="h-full w-full"
          preserveAspectRatio="xMidYMid slice"
          aria-label="Map of nearby hospitals in Koramangala, Bangalore"
        >
          {/* Subtle architectural road grid */}
          <g stroke="#DDD7C8" strokeWidth="1.2" fill="none">
            <path d="M-20 80 L520 120" />
            <path d="M-20 190 L520 165" />
            <path d="M-20 290 L520 330" />
            <path d="M-20 390 L520 360" />
            <path d="M90 -20 L120 480" />
            <path d="M220 -20 L195 480" />
            <path d="M330 -20 L360 480" />
            <path d="M430 -20 L415 480" />
          </g>
          {/* Main arterial avenues */}
          <g stroke="#E6E1D4" strokeWidth="10" fill="none" strokeLinecap="round">
            <path d="M-10 250 Q240 210 510 260" />
            <path d="M250 -10 Q270 220 210 470" />
          </g>
          <g stroke="#D4CEBE" strokeWidth="1" fill="none" strokeDasharray="4 6">
            <circle cx="255" cy="230" r="85" />
            <circle cx="255" cy="230" r="155" />
          </g>

          {/* User location pulse */}
          <circle cx="255" cy="230" r="16" fill="hsl(165 40% 16% / 0.12)" />
          <circle cx="255" cy="230" r="5.5" fill="hsl(165 40% 16%)" stroke="#FBF9F5" strokeWidth="2.5" />

          {/* Interactive Hospital Pins */}
          {hospitals.map((h) => {
            const active = selectedId === h.id;
            return (
              <g
                key={h.id}
                transform={`translate(${h.pin.x}, ${h.pin.y})`}
                onClick={() => setSelectedId(h.id)}
                className="cursor-pointer"
              >
                {active && (
                  <circle r="22" fill="hsl(16 48% 45% / 0.16)" className="transition-all" />
                )}
                <circle
                  r={active ? 9 : 6.5}
                  fill={active ? "hsl(16 48% 45%)" : "hsl(156 14% 39%)"}
                  stroke="#FBF9F5"
                  strokeWidth="2.5"
                />
                {active && (
                  <g transform="translate(0, -24)">
                    <rect
                      x="-68"
                      y="-20"
                      width="136"
                      height="24"
                      rx="12"
                      fill="#183931"
                    />
                    <text
                      textAnchor="middle"
                      y="-4"
                      fill="#F6F4EE"
                      fontSize="10"
                      fontFamily="Instrument Sans, sans-serif"
                      fontWeight="500"
                    >
                      {h.name.split(" ")[0]} · {h.distance}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Minimal floating location caption */}
        <div className="pointer-events-none absolute bottom-5 left-5 flex items-center gap-2 rounded-full bg-card/90 px-3.5 py-1.5 text-xs text-foreground shadow-sm backdrop-blur-sm">
          <Navigation className="h-3 w-3 text-primary" />
          <span className="font-medium">Koramangala, Bangalore</span>
        </div>
      </div>

      {/* Right — Open Editorial Directory */}
      <div className="flex flex-1 flex-col overflow-auto px-6 py-7 sm:px-9 lg:px-10 lg:py-8">
        <motion.header
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="border-b border-border pb-5"
        >
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Care Directory · Demo Data
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
            Nearby hospitals
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Select a hospital and let our AI voice agent call on your behalf with your medical context.
          </p>
        </motion.header>

        <div className="divide-y divide-border">
          {hospitals.map((hospital) => {
            const active = selectedId === hospital.id;
            const avail = availabilityMeta[hospital.availability];
            return (
              <div
                key={hospital.id}
                onClick={() => setSelectedId(hospital.id)}
                className={cn(
                  "group -mx-3 cursor-pointer rounded-xl px-3 py-5 transition-smooth",
                  active ? "bg-card/90" : "hover:bg-muted/40"
                )}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-foreground">
                        {hospital.name}
                      </h3>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium", avail.className)}>
                        {avail.label}
                      </span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {hospital.address}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 font-mono text-xs font-medium text-foreground font-tabular">
                    <Star className="h-3.5 w-3.5 fill-accent text-accent" />
                    {hospital.rating}
                  </div>
                </div>

                {/* Quiet specialties */}
                <p className="mt-3 text-xs text-secondary">
                  {hospital.specialties.join("  ·  ")}
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-5 font-mono text-xs text-muted-foreground font-tabular">
                    <span>{hospital.distance}</span>
                    <span className="flex items-center gap-1.5">
                      <Phone className="h-3 w-3" />
                      {hospital.phone}
                    </span>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBookAppointment(hospital);
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium tracking-wide transition-smooth",
                      active
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "border border-border text-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary"
                    )}
                  >
                    Call with AI
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
