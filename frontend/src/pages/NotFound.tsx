import { Link } from "react-router-dom";
import { ArrowLeft, Signpost } from "lucide-react";

export default function NotFound() {
  return (
    <div className="page">
      <section className="lake">
        <div className="lake-copy">
          <p className="flex items-center gap-2 font-semibold text-primary"><Signpost /> Error 404</p>
          <h1 className="mt-5">Page not found</h1>
          <p className="mt-4 max-w-sm text-secondary">Check the link or return to your weekly check-in.</p>
          <Link to="/" className="action mt-7"><ArrowLeft /> Back to check-in</Link>
        </div>
      </section>
    </div>
  );
}
