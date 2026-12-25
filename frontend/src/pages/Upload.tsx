import { useState, useCallback, useRef } from "react";
import { Upload, FileText, X, Check, ArrowRight, Stethoscope, FlaskConical, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  file: File;
}

const ACCEPTED_TYPES = [
  { title: "Lab reports", detail: "Blood panels, lipid profiles, metabolic tests" },
  { title: "Prescriptions", detail: "Handwritten or digital medication lists" },
  { title: "Scans & notes", detail: "Clinical impressions, imaging summaries" },
  { title: "Follow-ups", detail: "Consultation notes and discharge records" },
];

export default function UploadComponent() {
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [showClassificationDialog, setShowClassificationDialog] = useState(false);
  const [pendingFile, setPendingFile] = useState<UploadedFile | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback((fileList: globalThis.File[]) => {
    if (fileList.length === 0) return;

    const file = fileList[0];
    const newFile: UploadedFile = {
      id: Math.random().toString(36).slice(2, 11),
      name: file.name,
      size: file.size,
      type: file.type,
      file,
    };

    setPendingFile(newFile);
    setShowClassificationDialog(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      handleFiles(Array.from(e.dataTransfer.files));
    },
    [handleFiles]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) {
        handleFiles(Array.from(e.target.files));
      }
    },
    [handleFiles]
  );

  const handleClassification = async (classificationType: "prescription" | "lab_report") => {
    if (!pendingFile) return;

    setShowClassificationDialog(false);
    setIsProcessing(true);

    try {
      const formData = new FormData();
      formData.append("file", pendingFile.file);

      const endpoint =
        classificationType === "prescription"
          ? "http://localhost:8000/upload-prescription"
          : "http://localhost:8000/upload-lab-report";

      const response = await fetch(endpoint, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        let errorMessage = `Upload failed: ${response.statusText}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorData.error || errorMessage;
        } catch {
          // ignore non-JSON error body
        }
        throw new Error(errorMessage);
      }

      const result = await response.json();
      setFiles((prev) => [{ ...pendingFile, type: classificationType }, ...prev]);

      toast.success(
        `${classificationType === "prescription" ? "Prescription" : "Lab report"} processed and saved`
      );
      console.log("Processing result:", result);
    } catch (error: any) {
      console.error("Upload error:", error);
      toast.error(error?.message || "Failed to upload and process document");
    } finally {
      setIsProcessing(false);
      setPendingFile(null);
    }
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    toast.info("Removed from list");
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="min-h-full px-6 py-7 sm:px-9 lg:px-12 lg:py-9">
      {/* Classification Modal */}
      <Dialog
        open={showClassificationDialog}
        onOpenChange={(open) => {
          setShowClassificationDialog(open);
          if (!open) setPendingFile(null);
        }}
      >
        <DialogContent className="border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-semibold tracking-[-0.03em] text-foreground">
              Classify document
            </DialogTitle>
            <DialogDescription className="text-[13.5px] text-muted-foreground">
              {pendingFile
                ? `Choose how we should analyze "${pendingFile.name}".`
                : "Select the type of document you're uploading."}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 divide-y divide-border border-y border-border">
            <button
              onClick={() => handleClassification("prescription")}
              className="group flex w-full items-center gap-4 py-4 text-left transition-smooth hover:bg-muted/50 px-2 -mx-2 rounded-lg"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Stethoscope className="h-[18px] w-[18px]" strokeWidth={1.7} />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">Prescription</p>
                <p className="text-xs text-muted-foreground">
                  Doctor details, diagnosis, medicines &amp; dosage
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition-smooth group-hover:translate-x-1 group-hover:text-primary" />
            </button>

            <button
              onClick={() => handleClassification("lab_report")}
              className="group flex w-full items-center gap-4 py-4 text-left transition-smooth hover:bg-muted/50 px-2 -mx-2 rounded-lg"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                <FlaskConical className="h-[18px] w-[18px]" strokeWidth={1.7} />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">Lab Report</p>
                <p className="text-xs text-muted-foreground">
                  Blood tests, reference ranges &amp; risk analysis
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition-smooth group-hover:translate-x-1 group-hover:text-accent" />
            </button>
          </div>

          <button
            onClick={() => {
              setShowClassificationDialog(false);
              setPendingFile(null);
            }}
            className="mt-1 self-end text-xs font-medium text-muted-foreground hover:text-foreground transition-smooth"
          >
            Cancel
          </button>
        </DialogContent>
      </Dialog>

      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <motion.header
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="border-b border-border pb-6"
        >
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Document Intelligence
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
              Upload medical records
            </h1>
            <p className="text-sm text-muted-foreground">
              OCR + structured extraction for prescriptions and lab panels
            </p>
          </div>
        </motion.header>

        {/* Balanced 2-Column Layout */}
        <div className="mt-8 grid grid-cols-1 items-start gap-10 lg:grid-cols-[1.25fr_0.75fr] lg:gap-12">
          {/* Left — Dropzone & Session List */}
          <div>
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={cn(
                "group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center transition-smooth",
                isDragging
                  ? "border-primary bg-primary/[0.05]"
                  : "border-foreground/20 bg-card/75 hover:border-primary/50 hover:bg-card",
                isProcessing && "pointer-events-none opacity-65"
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple={false}
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={handleFileInput}
                className="absolute inset-0 cursor-pointer opacity-0"
                disabled={isProcessing}
                aria-label="Upload medical document"
              />

              <div
                className={cn(
                  "flex h-12 w-12 items-center justify-center rounded-full transition-smooth",
                  isDragging
                    ? "bg-primary text-primary-foreground"
                    : "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground"
                )}
              >
                {isProcessing ? (
                  <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.7} />
                ) : (
                  <Upload className="h-5 w-5" strokeWidth={1.7} />
                )}
              </div>

              <p className="mt-4 font-display text-xl font-semibold tracking-[-0.02em] text-foreground">
                {isProcessing
                  ? "Analyzing your document…"
                  : isDragging
                  ? "Release to classify"
                  : "Drop a document here"}
              </p>
              <p className="mt-1 text-[13px] text-muted-foreground">
                PDF, JPG, or PNG · One file at a time
              </p>

              {!isProcessing && (
                <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-xs font-medium tracking-wide text-primary-foreground transition-smooth group-hover:bg-primary/90">
                  Select file
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              )}
            </div>

            <AnimatePresence>
              {files.length > 0 && (
                <motion.section
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-8"
                >
                  <div className="flex items-baseline justify-between border-b border-border pb-2.5">
                    <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      Processed this session ({files.length})
                    </p>
                    <button
                      onClick={() => {
                        setFiles([]);
                        toast.info("List cleared");
                      }}
                      className="text-xs font-medium text-muted-foreground hover:text-foreground transition-smooth"
                    >
                      Clear all
                    </button>
                  </div>

                  <div className="divide-y divide-border/80">
                    {files.map((file) => (
                      <motion.div
                        key={file.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex items-center gap-3.5 py-3.5"
                      >
                        <FileText className="h-[18px] w-[18px] shrink-0 text-primary" strokeWidth={1.6} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {file.name}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <span className="font-mono font-tabular">{formatFileSize(file.size)}</span>
                            {" · "}
                            {file.type === "prescription" ? "Prescription" : "Lab Report"}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-optimal-soft px-2.5 py-0.5 text-[11px] font-medium text-optimal">
                          <Check className="h-3 w-3" />
                          Saved
                        </span>
                        <button
                          onClick={() => removeFile(file.id)}
                          aria-label={`Remove ${file.name}`}
                          className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-smooth"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </motion.div>
                    ))}
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>

          {/* Right — Supported Documents & Pipeline Steps */}
          <aside className="flex flex-col">
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              Supported documents
            </p>
            <div className="divide-y divide-border border-y border-border">
              {ACCEPTED_TYPES.map((item) => (
                <div key={item.title} className="py-3.5">
                  <p className="text-[13.5px] font-semibold text-foreground">{item.title}</p>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">{item.detail}</p>
                </div>
              ))}
            </div>

            <div className="mt-6 border-l-2 border-primary/40 pl-4">
              <p className="text-xs font-semibold text-foreground">
                What happens after upload
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                Gemini extracts verbatim text from your document, then our structured ADK agent parses medications or analyzes lab ranges and risk scores straight into Summaries.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
