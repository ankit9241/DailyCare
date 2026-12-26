import { useState, useEffect } from "react";
import { Loader2, FileDown, ExternalLink, AlertCircle, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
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
  return ["normal", "optimal", "good", "happy"].includes(s) ? "bg-optimal-soft text-optimal" : "bg-muted text-secondary";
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
  const [unavailable, setUnavailable] = useState<TabKey[]>([]);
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
    setLoading(true);
    const failures: TabKey[] = [];
    async function load<T>(tab: TabKey, path: string, update: (items: T[]) => void) {
      try {
        const response = await fetch(BACKEND_URL + path + "?limit=20");
        if (!response.ok) throw new Error("Unable to load records");
        const data = await response.json();
        if (!data.success || !Array.isArray(data[tab])) throw new Error("No record list");
        update(data[tab]);
      } catch {
        failures.push(tab);
      }
    }
    await Promise.all([
      load<CheckInSummary>("checkins", "/checkins/summaries", setCheckIns),
      load<PrescriptionSummary>("prescriptions", "/api/prescriptions/summaries", setPrescriptions),
      load<ReportSummary>("reports", "/api/reports/summaries", setReports),
    ]);
    setUnavailable(failures);
    setLoading(false);
  };

  useEffect(() => {
    fetchAllData();
    fetchLatestOverallReport();
  }, []);

  const formatDate = (timestamp: string) => {
    if (!timestamp) return "";
    const date = new Date(timestamp);
    if (isNaN(date.getTime())) return timestamp;
    return date.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatTime = (timestamp: string) => {
    if (!timestamp) return "";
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
    } catch (error) {
      console.error("Error generating overall report:", error);
      toast.error("Could not create your report. Please try again.");
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const tabs: Array<{ key: TabKey; label: string; count: number }> = [
    { key: "checkins", label: "Check-ins", count: checkIns.length },
    { key: "prescriptions", label: "Prescriptions", count: prescriptions.length },
    { key: "reports", label: "Lab reports", count: reports.length },
  ];

  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <h1>Health summaries</h1>
          <p>Review your latest records or create a combined PDF report.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {pdfPath && <a className="quiet" href={pdfPath} target="_blank" rel="noopener noreferrer">
            <ExternalLink /> Open PDF
          </a>}
          <button className="action" onClick={handleGenerateOverallReport}
            disabled={loading || isGeneratingReport || !tabs.some(tab => tab.count > 0)}>
            {isGeneratingReport ? <><Loader2 className="animate-spin" /> Creating PDF…</> : <><FileDown /> Create PDF</>}
          </button>
        </div>
      </header>

      <nav className="summary-nav" aria-label="Summary sections">
        {tabs.map(({ key, label, count }) => (
          <button key={key} aria-pressed={activeTab === key} onClick={() => setActiveTab(key)}>
            {label}
            {!loading && !unavailable.includes(key) && <span className="hidden rounded-lg bg-muted px-2 py-0.5 text-sm sm:inline">{count}</span>}
          </button>
        ))}
      </nav>

      {loading ? (
        <p className="panel flex justify-center gap-2 py-16" role="status"><Loader2 className="animate-spin" /> Loading records…</p>
      ) : unavailable.includes(activeTab) ? (
        <section className="panel flex flex-col items-center gap-3 px-4 py-16 text-center" role="status">
          <span className="tile-icon bg-watch-soft text-watch"><AlertCircle /></span>
          <h2 className="panel-title">Couldn’t load these records</h2>
          <p className="hint">Check your connection and try again.</p>
          <button className="quiet mt-2" onClick={fetchAllData}>Try again</button>
        </section>
      ) : (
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
                  kind="checkins"
                  title="No check-ins recorded yet"
                  description="Your saved conversations will appear here."
                />
              ) : (
                <div className="space-y-5">
                  {checkIns.map((checkIn) => (
                    <article key={checkIn.id} className="panel p-5 sm:p-8">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="panel-title">
                            {formatDate(checkIn.timestamp)}
                          </h3>
                          <p className="mt-0.5 text-sm text-muted-foreground font-tabular">
                            {formatTime(checkIn.timestamp)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          {checkIn.mood && (
                            <span
                              className={cn(
                                "rounded-full px-3 py-1 text-sm font-medium capitalize",
                                statusToneClass(checkIn.mood)
                              )}
                            >
                              {checkIn.mood}
                            </span>
                          )}
                          {checkIn.overall_score && (
                            <span className={cn("text-sm font-medium font-tabular", scoreTextClass(checkIn.overall_score))}>
                              Score {checkIn.overall_score}
                            </span>
                          )}
                        </div>
                      </div>

                      {checkIn.summary && (
                        <p className="mt-4 max-w-[72ch] text-base leading-relaxed text-foreground/90">
                          {checkIn.summary}
                        </p>
                      )}

                      {/* Sleep and energy */}
                      {(checkIn.sleep_quality || checkIn.energy_level) && (
                        <div className="mt-5 flex flex-wrap gap-x-10 gap-y-3 text-sm">
                          {checkIn.sleep_quality && (
                            <div>
                              <p className="text-sm font-semibold text-secondary">
                                Sleep
                              </p>
                              <p className="mt-0.5 font-medium text-foreground">
                                {checkIn.sleep_quality}
                              </p>
                            </div>
                          )}
                          {checkIn.energy_level && (
                            <div>
                              <p className="text-sm font-semibold text-secondary">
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
                            <p className="mb-2 text-sm font-semibold text-secondary">
                              Symptoms noted
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {checkIn.symptoms.map((symptom, idx) => (
                                <span
                                  key={idx}
                                  className="rounded-full bg-alert-soft px-2.5 py-0.5 text-sm font-medium text-alert"
                                >
                                  {symptom}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {checkIn.medications_taken?.length > 0 && (
                          <div>
                            <p className="mb-2 text-sm font-semibold text-secondary">
                              Medications taken
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {checkIn.medications_taken.map((med, idx) => (
                                <span
                                  key={idx}
                                  className="rounded-full bg-optimal-soft px-2.5 py-0.5 text-sm font-medium text-optimal"
                                >
                                  {med}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {checkIn.ai_insights?.length > 0 && (
                        <div className="mt-6 rounded-xl bg-primary-lighter p-4">
                          <p className="text-sm font-medium  text-primary">
                            AI notes
                          </p>
                          <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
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
                  kind="prescriptions"
                  title="No prescriptions uploaded"
                  description="Add a prescription to review your medicines and instructions."
                />
              ) : (
                <div className="space-y-5">
                  {prescriptions.map((rx) => (
                    <article key={rx.id} className="panel p-5 sm:p-8">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="panel-title">
                            {rx.prescription_date || formatDate(rx.timestamp)}
                          </h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {rx.doctor_name ? rx.doctor_name : "Prescription record"}
                            {rx.doctor_qualification && ` · ${rx.doctor_qualification}`}
                            {rx.hospital && ` · ${rx.hospital}`}
                          </p>
                        </div>
                        {rx.patient_name && (
                          <div className="text-right">
                            <p className="text-sm font-medium text-foreground">{rx.patient_name}</p>
                            {(rx.patient_age || rx.patient_gender) && (
                              <p className="text-sm text-muted-foreground font-tabular">
                                {rx.patient_age && `${rx.patient_age}y`}
                                {rx.patient_age && rx.patient_gender && " · "}
                                {rx.patient_gender}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {rx.prescription_summary && (
                        <p className="mt-4 max-w-[72ch] text-base leading-relaxed text-foreground/90">
                          {rx.prescription_summary}
                        </p>
                      )}

                      {(rx.diagnosis || rx.symptoms) && (
                        <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
                          {rx.diagnosis && (
                            <div>
                              <p className="text-sm font-semibold text-secondary">
                                Diagnosis
                              </p>
                              <p className="mt-1 text-sm font-medium text-foreground">{rx.diagnosis}</p>
                            </div>
                          )}
                          {rx.symptoms && (
                            <div>
                              <p className="text-sm font-semibold text-secondary">
                                Symptoms
                              </p>
                              <p className="mt-1 text-sm text-foreground/85">{rx.symptoms}</p>
                            </div>
                          )}
                        </div>
                      )}

                      {rx.medicines?.length > 0 && (
                        <div className="mt-7">
                          <p className="mb-2 text-sm font-semibold text-secondary">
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
                                    <p className="text-sm italic text-muted-foreground">
                                      {med.special_instructions}
                                    </p>
                                  )}
                                </div>
                                <p className="text-sm text-muted-foreground font-tabular">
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
                              <p className="text-sm  text-secondary">
                                Advice
                              </p>
                              <p className="mt-1 text-sm text-foreground/85">{rx.advice}</p>
                            </div>
                          )}
                          {rx.follow_up && (
                            <div className="border-l-2 border-watch/40 pl-4">
                              <p className="text-sm  text-watch">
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
                  kind="reports"
                  title="No lab reports yet"
                  description="Upload a lab report to review results and reference ranges."
                />
              ) : (
                <div className="space-y-5">
                  {reports.map((report) => (
                    <article key={report.id} className="panel p-5 sm:p-8">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="panel-title">
                            {report.report_date || formatDate(report.timestamp)}
                          </h3>
                          {report.report_time && (
                            <p className="mt-0.5 text-sm text-muted-foreground font-tabular">
                              {report.report_time}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          {report.overall_health_risk_index !== null &&
                            report.overall_health_risk_index !== undefined && (
                              <span className="text-sm text-muted-foreground font-tabular">
                                Risk index{" "}
                                <strong className="font-medium text-foreground">
                                  {report.overall_health_risk_index}
                                </strong>
                              </span>
                            )}
                          {report.severity && (
                            <span
                              className={cn(
                                "rounded-full px-3 py-1 text-sm font-medium capitalize",
                                statusToneClass(report.severity)
                              )}
                            >
                              {report.severity}
                            </span>
                          )}
                        </div>
                      </div>

                      {report.lab_summary_overview && (
                        <p className="mt-4 max-w-[72ch] text-base leading-relaxed text-foreground/90">
                          {report.lab_summary_overview}
                        </p>
                      )}

                      {report.critical_alerts?.length > 0 && (
                        <div className="mt-5 flex items-start gap-3 rounded-xl bg-alert-soft p-4">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alert" />
                          <div>
                            <p className="text-sm font-semibold  text-alert">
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
                          <table className="metrics w-full border-collapse text-left">
                            <thead>
                              <tr className="border-b border-border text-sm font-semibold text-secondary">
                                <th className="py-2.5 pr-4 font-medium">Test</th>
                                <th className="py-2.5 px-4 font-medium">Reference</th>
                                <th className="py-2.5 px-4 font-medium text-right">Value</th>
                                <th className="py-2.5 pl-4 font-medium text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60 text-sm">
                              {report.analyzed_metrics.map((metric, idx) => (
                                <tr
                                  key={idx}
                                  className="transition-smooth hover:bg-muted/40"
                                >
                                  <td data-heading="Test" className="py-3 pr-4 font-medium text-foreground">
                                    {metric.test_name}
                                  </td>
                                  <td data-heading="Reference" className="py-3 px-4 text-sm text-muted-foreground font-tabular">
                                    {metric.reference_range || "Unavailable"}
                                  </td>
                                  <td data-heading="Value" className="py-3 px-4 text-right text-sm font-medium text-foreground font-tabular">
                                    {metric.value ?? "Unavailable"} {metric.unit}
                                  </td>
                                  <td data-heading="Status" className="py-3 pl-4 text-right">
                                    <span
                                      className={cn(
                                        "inline-block rounded-full px-2.5 py-0.5 text-sm font-medium capitalize",
                                        statusToneClass(metric.status)
                                      )}
                                    >
                                      {metric.status || "Unrated"}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>

                        </div>
                      )}

                      {report.recommendations?.length > 0 && (
                        <div className="mt-7 rounded-xl bg-primary-lighter p-4">
                          <p className="text-sm font-medium  text-primary">
                            Recommendations
                          </p>
                          <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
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
      )}
    </div>
  );
}

function EmptyState({ kind, title, description }: {
  kind: TabKey;
  title: string;
  description: string;
}) {
  const checkIn = kind === "checkins";
  return (
    <div className="panel flex flex-col items-center px-4 py-16 text-center">
      <h2 className="panel-title">{title}</h2>
      <p className="hint mt-2 max-w-md">{description}</p>
      <Link className="quiet mt-5" to={checkIn ? "/" : "/upload"}>{checkIn ? "Go to check-in" : "Upload a document"}</Link>
    </div>
  );
}
