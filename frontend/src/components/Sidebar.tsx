import { NavLink } from "react-router-dom";
import {
  Mic,
  Upload,
  FileText,
  Calendar,
  Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navigation = [
  { name: "Check-In", href: "/", icon: Mic },
  { name: "Upload", href: "/upload", icon: Upload },
  { name: "Summaries", href: "/summaries", icon: FileText },
  { name: "Appointments", href: "/appointments", icon: Calendar },
  { name: "Insurance", href: "/insurance", icon: Shield },
];

interface SidebarProps {
  onNavigate?: () => void;
}

export const Sidebar = ({ onNavigate }: SidebarProps) => {
  return (
    <div className="flex h-screen w-60 flex-col border-r border-sidebar-border bg-sidebar">
      {/* Brand */}
      <div className="flex items-center gap-3 px-5 pt-6 pb-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-4 w-4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 20c-4.5-3.2-7-6.3-7-9.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 7 3.4C19 13.7 16.5 16.8 12 20Z" />
          </svg>
        </div>
        <div>
          <p className="font-display text-[18px] font-semibold leading-none tracking-[-0.03em] text-foreground">
            DailyCare
          </p>
          <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Health Companion
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 px-3 py-2" aria-label="Primary">
        {navigation.map((item) => (
          <NavLink
            key={item.name}
            to={item.href}
            end={item.href === "/"}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] font-medium transition-smooth",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
              )
            }
          >
            {({ isActive }) => (
              <>
                <item.icon
                  className={cn(
                    "h-[17px] w-[17px] transition-smooth",
                    isActive
                      ? "text-primary"
                      : "text-muted-foreground/80 group-hover:text-foreground"
                  )}
                  strokeWidth={isActive ? 2 : 1.75}
                />
                <span>{item.name}</span>
                {isActive && (
                  <span
                    className="ml-auto h-1.5 w-1.5 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Quiet Footer */}
      <div className="border-t border-sidebar-border px-6 py-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground/80">
          Continuous Care
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Voice check-ins, clinical records &amp; synthesis in one calm space.
        </p>
      </div>
    </div>
  );
};
