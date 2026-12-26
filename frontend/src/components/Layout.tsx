import { Suspense, useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { CircleHelp } from "lucide-react";
import { Navigation } from "./Sidebar";
import { navigation } from "./navigation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./ui/accordion";

const help = [
  ["How do I check in?", "Select Start check-in and allow microphone access. Talk to the AI assistant in English or Hindi. Choose Finish & save before leaving the page to keep your recording."],
  ["Where are my reports?", "Open Summaries to review your check-ins, prescriptions and lab results. Choose Create PDF to bring them together in one report."],
  ["How do I add a document?", "In Upload, choose one PDF, JPG or PNG. Select Prescription or Lab report to upload it. Compare the extracted details with your original document."],
  ["Does DailyCare call the hospital?", "The appointment call is a browser simulation. It can send a real report by email after confirmation. Contact the hospital directly to verify your booking."],
  ["Can I make the text larger?", "Use the Aa button at the top of the page. Select it again to return to standard text."],
];

function ReadingSize() {
  const [large, setLarge] = useState(() => {
    try { return localStorage.getItem("dailycare-large") === "true"; }
    catch { return false; }
  });
  useEffect(() => {
    document.documentElement.toggleAttribute("data-large", large);
    try { localStorage.setItem("dailycare-large", String(large)); }
    catch { /* Reading size still applies when storage is unavailable. */ }
  }, [large]);
  return (
    <button aria-pressed={large} aria-label="Large text" title="Toggle large text" onClick={() => setLarge(!large)}
      className="grid h-11 w-11 place-items-center rounded-xl text-lg font-semibold tracking-tight hover:bg-muted aria-pressed:bg-primary-lighter aria-pressed:text-primary">
      Aa
    </button>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const title = navigation.find(item => item.href === pathname)?.name
      ?? (pathname === "/agent-call" ? "Appointment call" : "Page not found");
    document.title = title + " | DailyCare";
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <>
      <a className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-white focus:p-3" href="#main">Skip to content</a>
      <header className="border-b bg-card">
        <div className="mx-auto flex h-[4.25rem] w-[91%] max-w-[1240px] items-center justify-between lg:h-20">
          <Link to="/" className="flex items-center gap-2 text-[1.5rem] font-bold tracking-[-.05em]" aria-label="DailyCare home">
            <img src="/dailycare.svg" alt="" width="36" height="36" />
            DailyCare
          </Link>
          <Navigation />
          <div className="flex items-center gap-1.5 text-secondary">
            <ReadingSize />
            <span className="h-5 w-px bg-border" />
            <Dialog>
              <DialogTrigger className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl text-[0.94rem] font-medium hover:text-primary sm:px-2" aria-label="Help">
                <CircleHelp size={20} /><span className="hidden sm:inline">Help</span>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>DailyCare help</DialogTitle>
                  <DialogDescription>Answers to common questions</DialogDescription>
                </DialogHeader>
                <Accordion type="single" collapsible>
                  {help.map(([question, answer]) => (
                    <AccordionItem key={question} value={question}>
                      <AccordionTrigger className="gap-3 text-left font-semibold">{question}</AccordionTrigger>
                      <AccordionContent className="hint">{answer}</AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </header>
      <main ref={main} id="main" tabIndex={-1} className="outline-none">
        <Suspense fallback={<p className="page hint" role="status">Loading…</p>}>
          <Outlet />
        </Suspense>
      </main>
    </>
  );
}
