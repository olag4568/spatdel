"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Building2, CheckCircle2, Clock3, FileText, Home,
  LoaderCircle, MapPin, Plus, RefreshCw, ShieldAlert, Pencil,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ListingStatus = "pending" | "approved" | "rejected" | "changes_requested" | null;
type Listing = {
  id: string;
  title: string;
  price: string;
  location: string | null;
  approval_status: ListingStatus;
  created_at: string;
  review_note: string | null;
};
type Filter = "all" | "pending" | "approved" | "attention";

function statusLabel(status: ListingStatus) {
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Rejected";
  if (status === "changes_requested") return "Changes requested";
  return "Under review";
}

function statusStyle(status: ListingStatus) {
  if (status === "approved") return "bg-emerald-50 text-emerald-700 border-emerald-100";
  if (status === "rejected") return "bg-rose-50 text-rose-700 border-rose-100";
  if (status === "changes_requested") return "bg-amber-50 text-amber-800 border-amber-100";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export default function MyPropertiesPage() {
  const router = useRouter();
  const supabase = createClient();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  async function loadListings() {
    setLoading(true);
    setError("");
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      router.replace("/login");
      return;
    }
    const { data, error: queryError } = await supabase.rpc("spatdel_get_my_property_reviews");
    if (queryError) {
      setError("We couldn't load your property submissions. Please refresh, or contact support if this continues.");
      setListings([]);
    } else {
      setListings((data ?? []) as Listing[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadListings();
    // The page loads once on entry; refresh is available as an explicit action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => ({
    all: listings.length,
    pending: listings.filter((item) => !item.approval_status || item.approval_status === "pending").length,
    approved: listings.filter((item) => item.approval_status === "approved").length,
    attention: listings.filter((item) => item.approval_status === "rejected" || item.approval_status === "changes_requested").length,
  }), [listings]);

  const visibleListings = useMemo(() => listings.filter((item) => {
    const status = item.approval_status ?? "pending";
    if (filter === "pending") return status === "pending";
    if (filter === "approved") return status === "approved";
    if (filter === "attention") return status === "rejected" || status === "changes_requested";
    return true;
  }), [filter, listings]);

  return (
    <main className="min-h-screen bg-[#f3f7f4] text-[#17382e]">
      <header className="sticky top-0 z-30 border-b border-[#e2eae5] bg-white/90 backdrop-blur-xl">
        <div className="spatdel-page-container spatdel-page-container--wide flex items-center justify-between gap-4 py-3.5 sm:px-7">
          <button onClick={() => router.push("/account")} className="flex items-center gap-3 text-left">
            <img src="/spatdel.png" alt="SPATDEL" className="h-11 w-auto object-contain" />
            <span className="hidden border-l border-[#e2eae5] pl-3 sm:block">
              <span className="block text-sm font-bold">My Properties</span>
              <span className="block text-xs text-[#718078]">Listing management</span>
            </span>
          </button>
          <div className="flex items-center gap-2">
            <button onClick={() => router.push("/agent")} className="inline-flex items-center gap-2 rounded-full bg-[#087b62] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#066851]">
              <Plus size={16} /> <span className="hidden sm:inline">Post a property</span><span className="sm:hidden">Post</span>
            </button>
            <button onClick={() => router.push("/account")} aria-label="Back to account" className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#dce6df] bg-white text-[#315347] hover:bg-[#f6faf7]">
              <ArrowLeft size={17} />
            </button>
          </div>
        </div>
      </header>

      <section className="spatdel-page-container spatdel-page-container--wide py-8 sm:px-7 sm:py-10">
        <div className="relative isolate overflow-hidden rounded-[1.8rem] bg-[#123d31] px-6 py-8 text-white sm:px-9 sm:py-10">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -bottom-28 right-[22%] h-56 w-56 rounded-full bg-[#35a77e]/20 blur-3xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#bce5d1]"><Building2 size={14} /> Your listings</p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Every property, in one place.</h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-[#d1e2da]">Follow each submission from review to approval. If our team needs changes, their feedback will appear with the listing.</p>
            </div>
            <button onClick={() => void loadListings()} disabled={loading} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/15 disabled:opacity-60">
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total submissions", value: counts.all, icon: Building2 },
            { label: "Under review", value: counts.pending, icon: Clock3 },
            { label: "Approved", value: counts.approved, icon: CheckCircle2 },
            { label: "Needs attention", value: counts.attention, icon: ShieldAlert },
          ].map((item) => {
            const Icon = item.icon;
            return <div key={item.label} className="rounded-2xl border border-[#e2eae5] bg-white p-5 shadow-[0_6px_24px_rgba(18,61,49,0.035)]">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-[#718078]">{item.label}</p>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e8f4ed] text-[#087b62]"><Icon size={18} /></span>
              </div>
              <p className="mt-3 text-3xl font-bold tabular-nums">{item.value}</p>
            </div>;
          })}
        </div>

        <div className="mt-8 rounded-[1.6rem] border border-[#e2eae5] bg-white p-5 shadow-[0_8px_30px_-24px_rgba(18,61,49,0.25)] sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="text-xl font-bold">Your submissions</h2><p className="mt-1 text-sm text-[#718078]">Review the latest status and any feedback from the SPATDEL team.</p></div>
            <div className="flex flex-wrap gap-2">
              {([
                ["all", "All", counts.all],
                ["pending", "Under review", counts.pending],
                ["approved", "Approved", counts.approved],
                ["attention", "Needs attention", counts.attention],
              ] as [Filter, string, number][]).map(([value, label, count]) => (
                <button key={value} onClick={() => setFilter(value)} className={"rounded-full px-3.5 py-2 text-xs font-bold transition " + (filter === value ? "bg-[#123d31] text-white" : "bg-[#f0f5f1] text-[#60756a] hover:bg-[#e5efe8]")}>{label} <span className="ml-1 opacity-75">{count}</span></button>
              ))}
            </div>
          </div>

          {error && <div role="alert" className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">{error}</div>}

          {loading ? (
            <div className="py-16 text-center"><LoaderCircle className="mx-auto animate-spin text-[#087b62]" size={30} /><p className="mt-3 text-sm text-[#718078]">Loading your properties...</p></div>
          ) : visibleListings.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-[#d8e5dc] bg-[#f8fbf8] px-5 py-12 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e8f4ed] text-[#087b62]"><Home size={25} /></div>
              <h3 className="mt-4 text-lg font-bold">{listings.length === 0 ? "No properties submitted yet" : "No listings in this view"}</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#718078]">{listings.length === 0 ? "When you submit a property, you can track its review progress and feedback here." : "Try another status filter to see your other submissions."}</p>
              {listings.length === 0 && <button onClick={() => router.push("/agent")} className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#087b62] px-5 py-3 text-sm font-bold text-white hover:bg-[#066851]"><Plus size={16} /> Submit your first property</button>}
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              {visibleListings.map((listing) => {
                const status = listing.approval_status ?? "pending";
                return <article key={listing.id} className="rounded-2xl border border-[#e4ebe6] bg-white p-5 transition hover:border-[#c7ddcf] sm:p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#17382e] sm:text-lg">{listing.title || "Untitled property"}</h3>
                        <span className={"inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-bold " + statusStyle(status)}>{statusLabel(status)}</span>
                      </div>
                      <p className="mt-2 text-lg font-bold text-[#087b62]">{listing.price}</p>
                      {listing.location && <p className="mt-2 flex items-center gap-1.5 text-sm text-[#718078]"><MapPin size={14} /> {listing.location}</p>}
                      <p className="mt-3 text-xs text-[#8a9991]">Submitted {new Date(listing.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#718078]"><FileText size={15} /> Submission record</span>
                      {(status === "rejected" || status === "changes_requested") && <button onClick={() => router.push(`/my-properties/${listing.id}/edit`)} className="inline-flex items-center gap-2 rounded-full bg-[#e8f4ed] px-3.5 py-2 text-xs font-bold text-[#087b62] transition hover:bg-[#d9eee1]"><Pencil size={14} /> Edit & resubmit</button>}
                    </div>
                  </div>
                  {listing.review_note && <div className={"mt-5 rounded-xl border p-4 " + (status === "rejected" || status === "changes_requested" ? "border-amber-200 bg-amber-50 text-amber-950" : "border-[#e2eae5] bg-[#f7faf7] text-[#52675d]")}>
                    <p className="text-xs font-bold uppercase tracking-wide">Feedback from SPATDEL</p>
                    <p className="mt-1 text-sm leading-6">{listing.review_note}</p>
                  </div>}
                </article>;
              })}
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-[#dce9df] bg-[#eaf4ed] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div><p className="font-bold text-[#234b3c]">Need to submit another property?</p><p className="mt-1 text-sm text-[#61786b]">New submissions are reviewed before appearing in public search.</p></div>
          <button onClick={() => router.push("/agent")} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#087b62] px-5 py-3 text-sm font-bold text-white hover:bg-[#066851]"><Plus size={16} /> Post a property</button>
        </div>
      </section>
    </main>
  );
}
