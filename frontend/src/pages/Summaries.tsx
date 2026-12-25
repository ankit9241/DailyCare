import { useState, useEffect } from "react";
import { Loader2, FileDown, ExternalLink, AlertCircle, Heart, Stethoscope, FlaskConical, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface CheckInSummary {
  id: number;
  timestamp: string;
  summary: string;
  mood: string;
  symptoms: string[];
  medications_taken: string[];
  sleep_quality: string;
  energy_level: string;
  concerns: string;
  ai_insights: string[];
  overall_score: string;
}

interface PrescriptionSummary {
  id: number;
  timestamp: string;
  prescription_date: string;
  doctor_name: string;
  doctor_qualification: string;
  doctor_registration_number: string;
  hospital: string;
  doctor_contact_info: string;
  patient_name: string;
  patient_age: string;
  patient_gender: string;
  medicines: Array<{
    name: string;
    dosage: string;
    frequency: string;
    duration: string;
    special_instructions: string;
  }>;
  diagnosis: string;
  symptoms: string;
  advice: string;
  follow_up: string;
  prescription_summary: string;
  file_path: string;
}

interface ReportSummary {
  id: number;
  timestamp: string;
  report_date: string;
  report_time: string;
  metrics: Array<{
    test_name: string;
    category: string;
    value: number;
    unit: string;
    reference_range: string;
    interpretation: string;
  }>;
  analyzed_metrics: Array<{
    test_name: string;
    status: string;
    value: number;
    unit: string;
    reference_range: string;
    interpretation: string;
  }>;
  pattern_insights: string[];
  category_scores: Array<{ category: string; score: number }>;
  overall_health_risk_index: number;
  severity: string;
  critical_flags: string[];
  lab_summary_overview: string;
  key_findings: Array<{ metric: string; value: string; interpretation: string }>;
  overall_risk: string;
  tone: string;
  recommendations: string[];
  critical_alerts: string[];
  file_path: string;
}

type TabKey = "checkins" | "prescriptions" | "reports";

const statusToneClass = (status: string) => {
  const s = status?.toLowerCase() || "";
  if (s.includes("critical") || s.includes("high") || s.includes("elevated") || s.includes("abnormal")) {
    return "bg-alert-soft text-alert";
  }
  if (s.includes("low") || s.includes("moderate") || s.includes("medium") || s.includes("watch") || s.includes("tired") || s.includes("stressed") || s.includes("anxious")) {
    return "bg-watch-soft text-watch";
  }
  return "bg-optimal-soft text-optimal";
};

const scoreTextClass = (score: string | number) => {
  const num = typeof score === "string" ? parseFloat(score) : score;
  if (isNaN(num)) return "text-foreground";
  if (num >= 80) return "text-optimal";
  if (num >= 60) return "text-watch";
  return "text-alert";
};

export default function Summaries() {
  const [checkIns, setCheckIns] = useState<CheckInSummary[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionSummary[]>([]);
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>("checkins");
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [pdfPath, setPdfPath] = useState<string | null>(null);
  const [, setReportId] = useState<number | null>(null);

  const BACKEND_URL = "http://localhost:8000";

  const fetchLatestOverallReport = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/latest-overall-report`);
      if (response.ok) {
        const result = await response.json();
        if (result.pdf_file_path) {
          setReportId(result.id);
          setPdfPath(`${BACKEND_URL}/${result.pdf_file_path}`);
        }
      } else if (response.status !== 404) {
        const errorData = await response.json();
        console.error("Error fetching latest overall report:", errorData);
      }
    } catch (error) {
      console.error("Error fetching latest overall report:", error);
    }
  };

  const fetchAllData = async () => {
    try {
      const [checkInsRes, prescriptionsRes, reportsRes] = await Promise.all([
        fetch(`${BACKEND_URL}/checkins/summaries?limit=20`),
        fetch(`${BACKEND_URL}/api/prescriptions/summaries?limit=20`),
        fetch(`${BACKEND_URL}/api/reports/summaries?limit=20`),
      ]);

      const [checkInsData, prescriptionsData, reportsData] = await Promise.all([
        checkInsRes.ok ? checkInsRes.json() : { success: false },
        prescriptionsRes.ok ? prescriptionsRes.json() : { success: false },
        reportsRes.ok ? reportsRes.json() : { success: false },
      ]);

      if (checkInsData.success) setCheckIns(checkInsData.checkins);
      if (prescriptionsData.success) setPrescriptions(prescriptionsData.prescriptions);
      if (reportsData.success) setReports(reportsData.reports);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("Could not reach the backend server");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
    fetchLatestOverallReport();
  }, []);

  const formatDate = (timestamp: string) => {
    const date = new Date(timestamp);
    if (isNaN(date.getTime())) return timestamp;
    return date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  };

  const handleGenerateOverallReport = async () => {
    setIsGeneratingReport(true);
    try {
      const response = await fetch(`${BACKEND_URL}/generate-overall-report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to generate report");
      }

      const result = await response.json();
      if (result.status === "success") {
        setReportId(result.id);
        setPdfPath(`${BACKEND_URL}/${result.pdf_file_path}`);
        toast.success("Overall report generated");
        await fetchLatestOverallReport();
      } else {
        throw new Error(result.message || "Report generation failed");
      }
    } catch (error: any) {
      console.error("Error generating overall report:", error);
      toast.error(error.message || "Failed to generate overall report");
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const tabs: Array<{ key: TabKey; label: string; count: number; icon: typeof Heart }> = [
    { key: "checkins", label: "Check-ins", count: checkIns.length, icon: Heart },
    { key: "prescriptions", label: "Prescriptions", count: prescriptions.length, icon: Stethoscope },
    { key: "reports", label: "Lab reports", count: reports.length, icon: FlaskConical },
  ];

  if (loading) {
    return (
      <div className="flex min-h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin text-primary" strokeWidth={1.6} />
          <p className="text-sm">Loading health record…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full px-6 py-7 sm:px-9 lg:px-12 lg:py-9">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <motion.header
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
              Clinical Archive
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
              Health summaries
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Every voice check-in, prescription, and lab panel distilled into one record.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {pdfPath && (
              <a
                href={pdfPath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-medium text-foreground transition-smooth hover:bg-muted"
              >
                <ExternalLink className="h-3.5 w-3.5 text-secondary" />
                Open PDF
              </a>
            )}
            <button
              onClick={handleGenerateOverallReport}
              disabled={isGeneratingReport}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-medium tracking-wide text-primary-foreground transition-smooth hover:bg-primary/90 disabled:opacity-60"
            >
              {isGeneratingReport ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Synthesizing…
                </>
              ) : (
                <>
                  <FileDown className="h-3.5 w-3.5" />
                  Prepare report
                </>
              )}
            </button>
          </div>
        </motion.header>

        {/* Underline Tabs */}
        <nav
          className="mt-7 flex gap-7 border-b border-border overflow-x-auto"
          aria-label="Summary sections"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  "relative flex shrink-0 items-center gap-2 pb-3.5 text-[13.5px] font-medium transition-smooth",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <tab.icon className="h-4 w-4" strokeWidth={active ? 2 : 1.6} />
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] text-muted-foreground font-tabular">
                  {tab.count}
                </span>
                {active && (
                  <motion.span
                    layoutId="summaries-tab-underline"
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                    className="absolute inset-x-0 -bottom-px h-[2px] bg-primary"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Content */}
        <div className="mt-2">
          <AnimatePresence mode="wait">
            {/* CHECK-INS */}
            {activeTab === "checkins" && (
              <motion.div
                key="checkins"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                {checkIns.length === 0 ? (
                  <EmptyState
                    icon={Heart}
                    title="No check-ins recorded yet"
                    description="Start your first voice check-in to build a continuous health timeline."
                  />
                ) : (
                  <div className="divide-y divide-border">
                    {checkIns.map((checkIn) => (
                      <article key={checkIn.id} className="py-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-foreground">
                              {formatDate(checkIn.timestamp)}
                            </h3>
                            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground font-tabular">
                              {formatTime(checkIn.timestamp)}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            {checkIn.mood && (
                              <span
                                className={cn(
                                  "rounded-full px-3 py-1 text-[11.5px] font-medium capitalize",
                                  statusToneClass(checkIn.mood)
                                )}
                              >
                                {checkIn.mood}
                              </span>
                            )}
                            {checkIn.overall_score && (
                              <span className={cn("font-mono text-sm font-medium font-tabular", scoreTextClass(checkIn.overall_score))}>
                                {checkIn.overall_score}
                              </span>
                            )}
                          </div>
                        </div>

                        {checkIn.summary && (
                          <p className="mt-4 max-w-2xl text-[14.5px] leading-relaxed text-foreground/90">
                            {checkIn.summary}
                          </p>
                        )}

                        {/* Quiet inline metadata strip */}
                        {(checkIn.sleep_quality || checkIn.energy_level) && (
                          <div className="mt-5 flex flex-wrap gap-x-10 gap-y-3 text-sm">
                            {checkIn.sleep_quality && (
                              <div>
                                <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                                  Sleep
                                </p>
                                <p className="mt-0.5 font-medium text-foreground">
                                  {checkIn.sleep_quality}
                                </p>
                              </div>
                            )}
                            {checkIn.energy_level && (
                              <div>
                                <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                                  Energy
                                </p>
                                <p className="mt-0.5 font-medium text-foreground">
                                  {checkIn.energy_level}
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Symptoms & Medications */}
                        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
                          {checkIn.symptoms?.length > 0 && (
                            <div>
                              <p className="mb-2 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                                Symptoms noted
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {checkIn.symptoms.map((symptom, idx) => (
                                  <span
                                    key={idx}
                                    className="rounded-full bg-alert-soft px-2.5 py-0.5 text-xs font-medium text-alert"
                                  >
                                    {symptom}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {checkIn.medications_taken?.length > 0 && (
                            <div>
                              <p className="mb-2 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                                Medications taken
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {checkIn.medications_taken.map((med, idx) => (
                                  <span
                                    key={idx}
                                    className="rounded-full bg-optimal-soft px-2.5 py-0.5 text-xs font-medium text-optimal"
                                  >
                                    {med}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {checkIn.ai_insights?.length > 0 && (
                          <div className="mt-6 border-l-2 border-primary/40 pl-4">
                            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-primary">
                              Insights
                            </p>
                            <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
                              {checkIn.ai_insights.map((insight, idx) => (
                                <li key={idx}>{insight}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {/* PRESCRIPTIONS */}
            {activeTab === "prescriptions" && (
              <motion.div
                key="prescriptions"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                {prescriptions.length === 0 ? (
                  <EmptyState
                    icon={Stethoscope}
                    title="No prescriptions uploaded"
                    description="Upload a prescription photo to extract medications, dosage, and advice."
                  />
                ) : (
                  <div className="divide-y divide-border">
                    {prescriptions.map((rx) => (
                      <article key={rx.id} className="py-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-foreground">
                              {rx.prescription_date || formatDate(rx.timestamp)}
                            </h3>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {rx.doctor_name ? `Dr. ${rx.doctor_name}` : "Prescription record"}
                              {rx.doctor_qualification && ` · ${rx.doctor_qualification}`}
                              {rx.hospital && ` — ${rx.hospital}`}
                            </p>
                          </div>
                          {rx.patient_name && (
                            <div className="text-right">
                              <p className="text-sm font-medium text-foreground">{rx.patient_name}</p>
                              {(rx.patient_age || rx.patient_gender) && (
                                <p className="font-mono text-[11px] text-muted-foreground font-tabular">
                                  {rx.patient_age && `${rx.patient_age}y`}
                                  {rx.patient_age && rx.patient_gender && " · "}
                                  {rx.patient_gender}
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {rx.prescription_summary && (
                          <p className="mt-4 max-w-2xl text-[14.5px] leading-relaxed text-foreground/90">
                            {rx.prescription_summary}
                          </p>
                        )}

                        {(rx.diagnosis || rx.symptoms) && (
                          <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
                            {rx.diagnosis && (
                              <div>
                                <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                                  Diagnosis
                                </p>
                                <p className="mt-1 text-sm font-medium text-foreground">{rx.diagnosis}</p>
                              </div>
                            )}
                            {rx.symptoms && (
                              <div>
                                <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                                  Symptoms
                                </p>
                                <p className="mt-1 text-sm text-foreground/85">{rx.symptoms}</p>
                              </div>
                            )}
                          </div>
                        )}

                        {rx.medicines?.length > 0 && (
                          <div className="mt-7">
                            <p className="mb-2 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                              Prescribed medications
                            </p>
                            <div className="divide-y divide-border/70 border-y border-border/70">
                              {rx.medicines.map((med, idx) => (
                                <div
                                  key={idx}
                                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between"
                                >
                                  <div>
                                    <p className="text-sm font-medium text-foreground">{med.name}</p>
                                    {med.special_instructions && (
                                      <p className="text-xs italic text-muted-foreground">
                                        {med.special_instructions}
                                      </p>
                                    )}
                                  </div>
                                  <p className="font-mono text-xs text-muted-foreground font-tabular">
                                    {[med.dosage, med.frequency, med.duration].filter(Boolean).join(" · ")}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {(rx.advice || rx.follow_up) && (
                          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
                            {rx.advice && (
                              <div className="border-l-2 border-secondary/40 pl-4">
                                <p className="text-[11px] uppercase tracking-[0.14em] text-secondary">
                                  Advice
                                </p>
                                <p className="mt-1 text-sm text-foreground/85">{rx.advice}</p>
                              </div>
                            )}
                            {rx.follow_up && (
                              <div className="border-l-2 border-watch/40 pl-4">
                                <p className="text-[11px] uppercase tracking-[0.14em] text-watch">
                                  Follow-up
                                </p>
                                <p className="mt-1 text-sm text-foreground/85">{rx.follow_up}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {/* LAB REPORTS */}
            {activeTab === "reports" && (
              <motion.div
                key="reports"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                {reports.length === 0 ? (
                  <EmptyState
                    icon={FlaskConical}
                    title="No lab reports analyzed"
                    description="Upload a blood panel or diagnostic report to track values and risk trends."
                  />
                ) : (
                  <div className="divide-y divide-border">
                    {reports.map((report) => (
                      <article key={report.id} className="py-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="font-display text-xl font-semibold tracking-[-0.02em] text-foreground">
                              {report.report_date || formatDate(report.timestamp)}
                            </h3>
                            {report.report_time && (
                              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground font-tabular">
                                {report.report_time}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            {report.overall_health_risk_index !== null &&
                              report.overall_health_risk_index !== undefined && (
                                <span className="font-mono text-xs text-muted-foreground font-tabular">
                                  Risk index{" "}
                                  <strong className="font-medium text-foreground">
                                    {report.overall_health_risk_index}
                                  </strong>
                                </span>
                              )}
                            {report.severity && (
                              <span
                                className={cn(
                                  "rounded-full px-3 py-1 text-[11.5px] font-medium capitalize",
                                  statusToneClass(report.severity)
                                )}
                              >
                                {report.severity}
                              </span>
                            )}
                          </div>
                        </div>

                        {report.lab_summary_overview && (
                          <p className="mt-4 max-w-2xl text-[14.5px] leading-relaxed text-foreground/90">
                            {report.lab_summary_overview}
                          </p>
                        )}

                        {report.critical_alerts?.length > 0 && (
                          <div className="mt-5 flex items-start gap-3 border-l-2 border-alert pl-4 py-1">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alert" />
                            <div>
                              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-alert">
                                Attention needed
                              </p>
                              <ul className="mt-1 space-y-1 text-sm text-alert/90">
                                {report.critical_alerts.map((alert, idx) => (
                                  <li key={idx}>{alert}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        )}

                        {report.analyzed_metrics?.length > 0 && (
                          <div className="mt-7 overflow-x-auto">
                            <table className="w-full min-w-[520px] border-collapse text-left">
                              <thead>
                                <tr className="border-b border-border text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                                  <th className="py-2.5 pr-4 font-medium">Marker</th>
                                  <th className="py-2.5 px-4 font-medium">Reference</th>
                                  <th className="py-2.5 px-4 font-medium text-right">Value</th>
                                  <th className="py-2.5 pl-4 font-medium text-right">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border/60 text-sm">
                                {report.analyzed_metrics.slice(0, 100).map((metric, idx) => (
                                  <tr
                                    key={idx}
                                    className="transition-smooth hover:bg-muted/40"
                                  >
                                    <td className="py-3 pr-4 font-medium text-foreground">
                                      {metric.test_name}
                                    </td>
                                    <td className="py-3 px-4 font-mono text-xs text-muted-foreground font-tabular">
                                      {metric.reference_range || "—"}
                                    </td>
                                    <td className="py-3 px-4 text-right font-mono text-[13px] font-medium text-foreground font-tabular">
                                      {metric.value} {metric.unit}
                                    </td>
                                    <td className="py-3 pl-4 text-right">
                                      <span
                                        className={cn(
                                          "inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize",
                                          statusToneClass(metric.status)
                                        )}
                                      >
                                        {metric.status || "Normal"}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            {report.analyzed_metrics.length > 100 && (
                              <p className="mt-3 text-xs text-muted-foreground">
                                +{report.analyzed_metrics.length - 100} additional markers omitted
                              </p>
                            )}
                          </div>
                        )}

                        {report.recommendations?.length > 0 && (
                          <div className="mt-7 border-l-2 border-primary/40 pl-4">
                            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-primary">
                              Recommendations
                            </p>
                            <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
                              {report.recommendations.map((rec, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-primary/70" />
                                  <span>{rec}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Heart;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="h-5 w-5" strokeWidth={1.6} />
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold tracking-[-0.02em] text-foreground">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
