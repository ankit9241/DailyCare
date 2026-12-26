import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Phone, Star, Search, Info, X, Loader2 } from "lucide-react";

interface Hospital {
  id: number;
  name: string;
  address: string;
  rating?: number;
  specialties: string[];
  phone: string;
}

const hospitals: Hospital[] = [
  {
    id: 1,
    name: "Apollo Multispecialty Hospital",
    address: "123 MG Road, Bangalore",
    rating: 4.8,
    specialties: ["Cardiology", "Neurology", "Orthopedics"],
    phone: "+91 80 1234 5678",
  },
  {
    id: 2,
    name: "Manipal Hospital",
    address: "456 HAL Airport Road, Bangalore",
    rating: 4.6,
    specialties: ["General Medicine", "Pediatrics", "ENT"],
    phone: "+91 80 2345 6789",
  },
  {
    id: 3,
    name: "Fortis Hospital",
    address: "789 Bannerghatta Road, Bangalore",
    rating: 4.7,
    specialties: ["Oncology", "Gastroenterology", "Nephrology"],
    phone: "+91 80 3456 7890",
  },
];

interface DirectoryEntry {
  id: number;
  name: string;
  location?: string;
  reviews?: number;
  speciality?: string;
  contact_info?: string;
}

const BACKEND_URL = "http://localhost:8000";

export default function Appointments() {
  const navigate = useNavigate();
  const [hospitalList, setHospitalList] = useState<Hospital[]>(hospitals);
  const [isUsingFallback, setIsUsingFallback] = useState(true);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadHospitals = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/hospitals`);
        if (!res.ok) return;
        const json = await res.json();
        const rows = Array.isArray(json.data) ? json.data : [];
        if (rows.length === 0) return;

        const mapped: Hospital[] = rows.map((row: DirectoryEntry) => ({
          id: row.id,
          name: row.name,
          address: row.location || "Address not specified",
          rating: typeof row.reviews === "number" ? row.reviews : undefined,
          specialties: row.speciality
            ? String(row.speciality)
                .split(",")
                .map((s: string) => s.trim())
                .filter(Boolean)
            : [],
          phone: row.contact_info || "Not listed",
        }));

        setHospitalList(mapped);
        setIsUsingFallback(false);
      } catch {
        // The fallback list is always marked as sample data.
      } finally {
        setLoading(false);
      }
    };

    loadHospitals();
  }, []);

  const handleBookAppointment = (hospital: Hospital) => {
    navigate("/agent-call", { state: { hospital } });
  };

  const results = hospitalList.filter(hospital =>
    [hospital.name, hospital.address, ...hospital.specialties].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <h1>Appointments</h1>
          <p>Find a hospital and prepare for a booking call with the AI assistant.</p>
        </div>
      </header>
      <section className="panel px-4 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 py-5 sm:py-6">
          <h2 className="panel-title">Hospital directory</h2>
          <div className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-input px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring sm:max-w-sm">
            <Search size={19} />
            <input aria-label="Search hospitals, areas or specialties" placeholder="Hospital, area or specialty" value={query}
              className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
              onChange={event => setQuery(event.target.value)} />
            {query && <button aria-label="Clear search" className="grid h-11 w-11 place-items-center" onClick={() => setQuery("")}><X size={18} /></button>}
          </div>
        </div>
        {!loading && isUsingFallback && <p className="notice mb-4"><Info />Sample directory. Hospital details and phone numbers are for demonstration only.</p>}
        {loading ? <p role="status" className="flex justify-center gap-2 py-14"><Loader2 className="animate-spin" /> Loading hospitals…</p>
          : results.length === 0 ? <div className="border-t py-14 text-center" role="status">
            <h3 className="panel-title">No matching hospitals</h3>
            <button className="text-link mt-2" onClick={() => setQuery("")}>Show all hospitals</button>
          </div> : results.map(hospital => (
            <article key={hospital.id} className="flex flex-col justify-between gap-5 border-t py-6 md:flex-row md:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <h3 className="text-lg">{hospital.name}</h3>
                  {hospital.rating != null && <span className="flex items-center gap-1 text-sm font-semibold" aria-label={"Rating " + hospital.rating}>
                    <Star size={16} className="fill-[#f4ba57] text-[#99601a]" />{hospital.rating}
                  </span>}
                </div>
                <div className="hint mt-1.5 flex flex-wrap gap-x-5 gap-y-1">
                  <p>{hospital.address}</p>
                  <p>{hospital.phone}</p>
                </div>
                {hospital.specialties.length > 0 && <p className="mt-2.5 text-[.94rem] text-secondary">{hospital.specialties.join("  ·  ")}</p>}
              </div>
              <button onClick={() => handleBookAppointment(hospital)} className="quiet shrink-0" aria-label={"Prepare call with " + hospital.name}>
                <Phone /> Prepare call
              </button>
            </article>
          ))}
      </section>
      <p className="hint mt-5 flex gap-2"><Info className="mt-1" size={16} />Calls run as browser simulations. Contact the hospital directly to confirm an appointment.</p>
    </div>
  );
}
