import { useState, useCallback, useRef } from "react";
import { Upload, FileText, X, Check, ArrowRight, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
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

const documentTypes = [
  { type: "prescription", name: "Prescription", detail: "Medicines, doses and instructions from your doctor." },
  { type: "lab_report", name: "Lab report", detail: "Test results, units and reference ranges." },
] as const;

export default function UploadComponent() {
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [showClassificationDialog, setShowClassificationDialog] = useState(false);
  const [pendingFile, setPendingFile] = useState<UploadedFile | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback((fileList: globalThis.File[]) => {
    if (fileList.length === 0) return;

    if (fileInputRef.current) fileInputRef.current.value = "";
    if (fileList.length > 1) return toast.error("Choose one document at a time.");
    const file = fileList[0];
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name) || !file.size) {
      toast.error("Choose a non-empty PDF, JPG or PNG file.");
      return;
    }
    const newFile: UploadedFile = {
      id: Math.random().toString(36).slice(2, 11),
      name: file.name,
      size: file.size,
      type: file.type,
      file,
    };

    setPendingFile(newFile);
    setShowClassificationDialog(true);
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

      await response.json();
      setFiles((prev) => [{ ...pendingFile, type: classificationType }, ...prev]);

      toast.success(
        `${classificationType === "prescription" ? "Prescription" : "Lab report"} processed and saved`
      );
    } catch (error) {
      console.error("Upload error:", error);
      toast.error("Upload failed. Check your connection and choose the file again.");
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
    <div className="page">
      <header className="page-heading">
        <div>
          <h1>Upload a medical record</h1>
          <p>Choose a file, then tell us which type of document it is.</p>
        </div>
        <Link to="/summaries" className="text-link">View summaries <ArrowRight /></Link>
      </header>

      <Dialog open={showClassificationDialog} onOpenChange={(open) => {
        setShowClassificationDialog(open);
        if (!open) setPendingFile(null);
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>What are you uploading?</DialogTitle>
            <DialogDescription>Choose a type to upload and save this file.</DialogDescription>
          </DialogHeader>
          {pendingFile && <div className="flex min-w-0 items-center gap-2 rounded-xl bg-muted p-3 text-sm">
            <FileText size={18} /> {pendingFile.name} · {formatFileSize(pendingFile.size)}
          </div>}
          {documentTypes.map(({ type, name, detail }) => (
            <button key={type} onClick={() => handleClassification(type)}
              className="group flex items-center gap-3 rounded-xl border p-3 text-left transition-smooth hover:border-primary-light hover:bg-primary-lighter">
              <span className="flex-1"><strong className="block font-semibold">{name}</strong><span className="hint">{detail}</span></span>
              <ArrowRight className="text-primary transition-transform group-hover:translate-x-1" size={18} />
            </button>
          ))}
          <button className="quiet" onClick={() => { setShowClassificationDialog(false); setPendingFile(null); }}>Cancel</button>
        </DialogContent>
      </Dialog>

      <div className="grid gap-6 lg:grid-cols-[1.7fr_1fr]">
        <div className="min-w-0">
          <div className="panel p-3 sm:p-5">
            <div onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}
              className={cn("group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-3 py-12 text-center transition-smooth focus-within:ring-2 focus-within:ring-ring sm:py-16",
                isDragging ? "border-primary bg-primary-lighter" : "border-primary-light bg-[#f6faff] hover:border-primary hover:bg-primary-lighter",
                isProcessing && "pointer-events-none")}>
              <input ref={fileInputRef} type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={handleFileInput}
                className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                disabled={isProcessing} aria-label="Choose a medical document" />
              <svg aria-hidden="true" viewBox="0 0 140 106" width="128" className="mb-4">
                <path fill="#3661a2" d="M14 87V27q0-8 8-8h30l11 10h51q9 0 9 9v49z" />
                <g transform="rotate(9 75 54)" className="transition-transform duration-300 group-hover:-translate-y-1">
                  <rect x="39" y="8" width="70" height="81" rx="6" fill="white" stroke="#a6bfdf" />
                  <path stroke="#5b85c0" strokeWidth="5" d="M54 18v15m-7.5-7.5h15" />
                  <path stroke="#c1d3eb" strokeWidth="3" d="M69 22h30m-30 7h22M48 41h52M48 50h43" />
                </g>
                <path fill="#91b5ea" d="M14 87 7 53q-1-8 7-8h40l10 8h62q8 0 6 9l-7 26q-2 8-11 8H25q-9 0-11-9" />
                <path fill="#6594d5" d="m14 88 67-35h45q8 0 6 9l-7 26q-2 8-11 8H25q-9 0-11-8" />
              </svg>
              <h2 className="panel-title" role="status">{isProcessing ? "Processing your document…" : isDragging ? "Drop your file here" : "Add a document"}</h2>
              <p className="hint mt-2">One PDF, JPG or PNG at a time</p>
              <span className="action mt-5">{isProcessing ? <><Loader2 className="animate-spin" /> Uploading…</> : <><Upload /> Choose file</>}</span>
              {!isProcessing && <p className="mt-3 hidden text-sm text-muted-foreground sm:block">or drag and drop it here</p>}
            </div>
          </div>
          <AnimatePresence>
            {files.length > 0 && (
              <motion.section
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="panel mt-6 p-5"
              >
                <div className="flex items-baseline justify-between border-b border-border pb-2.5">
                  <p className="font-semibold">
                    Processed this session ({files.length})
                  </p>
                  <button
                    onClick={() => {
                      setFiles([]);
                      toast.info("List cleared");
                    }}
                    className="text-link"
                  >
                    Clear list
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
                        <p className="mt-0.5 text-sm text-muted-foreground">
                          <span className="font-mono font-tabular">{formatFileSize(file.size)}</span>
                          {" · "}
                          {file.type === "prescription" ? "Prescription" : "Lab Report"}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-optimal-soft px-2.5 py-0.5 text-sm font-medium text-optimal">
                        <Check className="h-3 w-3" />
                        Saved
                      </span>
                      <button
                        onClick={() => removeFile(file.id)}
                        aria-label={`Remove from list: ${file.name}`}
                        className="rounded-full p-3 text-muted-foreground hover:bg-muted hover:text-foreground transition-smooth"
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

        <aside className="panel self-start p-6 sm:p-8">
          <h2 className="panel-title">Supported documents</h2>
          {documentTypes.map(({ name, detail }) => (
            <div key={name} className="mt-6 flex items-start gap-4 ml-4">
              <div><h3>{name}</h3><p className="hint mt-1">{detail}</p></div>
            </div>
          ))}
          <p className="hint mt-6 border-t pt-5">Use a clear photo with all four corners visible. Check the AI summary against your original document after upload.</p>
        </aside>
      </div>
    </div>
  );
}
