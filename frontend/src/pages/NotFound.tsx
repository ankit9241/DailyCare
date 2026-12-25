import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.22em] text-secondary">
        Error 404
      </p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-[-0.03em] text-foreground sm:text-5xl">
        Page not found
      </h1>
      <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
        We couldn&apos;t find the page you were looking for. Let&apos;s bring you back to your health workspace.
      </p>
      <Link
        to="/"
        className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-medium tracking-wide text-primary-foreground transition-smooth hover:bg-primary/90"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Check-In
      </Link>
    </div>
  );
};

export default NotFound;
