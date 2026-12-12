"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock3, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ActiveCommunity = {
  id: string;
  name: string;
  country: string;
  state: string | null;
  local_government: string | null;
};

type ChairmanApplication = {
  id: string;
  community_id: string | null;
  community_name: string;
  phone: string | null;
  reason: string | null;
  leadership_experience: string | null;
  improvement_plan: string | null;
  status: "pending" | "approved" | "rejected";
  review_note: string | null;
  created_at: string;
};

export default function ChairmanApplicationPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [communities, setCommunities] = useState<ActiveCommunity[]>([]);
  const [selectedCommunityId, setSelectedCommunityId] = useState("");
  const [application, setApplication] = useState<ChairmanApplication | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [experience, setExperience] = useState("");
  const [improvements, setImprovements] = useState("");
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadPage = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      router.replace("/login?next=/chairman/apply");
      return;
    }

    const user = authData.user;
    setEmail(user.email || "");

    const [profileResult, membershipsResult, applicationResult] = await Promise.all([
      supabase.from("profiles").select("full_name, contact_phone").eq("id", user.id).maybeSingle(),
      supabase
        .from("community_memberships")
        .select("community_id, status, communities!inner(id, name, country, state, local_government)")
        .eq("member_id", user.id)
        .eq("status", "active"),
      supabase
        .from("chairman_applications")
        .select("id, community_id, community_name, phone, reason, leadership_experience, improvement_plan, status, review_note, created_at")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    if (profileResult.error) {
      setError("Your profile details could not be loaded. Please refresh and try again.");
    } else {
      setFullName(profileResult.data?.full_name || "");
      setPhone(profileResult.data?.contact_phone || "");
    }

    if (membershipsResult.error) {
      setError((current) => current || "Your active community memberships could not be loaded.");
    } else {
      const rows = (membershipsResult.data || []) as unknown as Array<{
        community_id: string;
        communities: ActiveCommunity | ActiveCommunity[] | null;
      }>;
      const activeCommunities = rows
        .map((row) => Array.isArray(row.communities) ? row.communities[0] : row.communities)
        .filter((community): community is ActiveCommunity => Boolean(community));
      setCommunities(activeCommunities);

      const requestedCommunityId = new URLSearchParams(window.location.search).get("community") || "";
      const preferredCommunityId = applicationResult.data?.community_id || requestedCommunityId;
      setSelectedCommunityId(
        activeCommunities.some((community) => community.id === preferredCommunityId)
          ? preferredCommunityId
          : activeCommunities[0]?.id || ""
      );
    }

    if (applicationResult.error) {
      setError((current) => current || "Your previous application status could not be loaded.");
    } else if (applicationResult.data) {
      const existing = applicationResult.data as ChairmanApplication;
      setApplication(existing);
      setPhone(existing.phone || profileResult.data?.contact_phone || "");
      setReason(existing.reason || "");
      setExperience(existing.leadership_experience || "");
      setImprovements(existing.improvement_plan || "");
    }

    setLoading(false);
  }, [router, supabase]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  async function submitApplication(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!selectedCommunityId) {
      setError("Choose a community where you are an active member.");
      return;
    }
    if (reason.trim().length < 20) {
      setError("Please explain why you want to become chairman in at least 20 characters.");
      return;
    }
    if (improvements.trim().length < 20) {
      setError("Please describe how you would improve the community in at least 20 characters.");
      return;
    }
    if (!declarationAccepted) {
      setError("Please confirm that the information you provided is accurate.");
      return;
    }

    setSubmitting(true);
    const { data, error: submitError } = await supabase.rpc(
      "spatdel_submit_chairman_application",
      {
        target_community_id: selectedCommunityId,
        applicant_phone: phone.trim(),
        application_reason: reason.trim(),
        applicant_experience: experience.trim(),
        proposed_improvements: improvements.trim(),
        declaration_accepted: declarationAccepted,
      }
    );

    if (submitError) {
      setError(submitError.message || "Your application could not be submitted.");
      setSubmitting(false);
      return;
    }

    const selectedCommunity = communities.find((community) => community.id === selectedCommunityId);
    setApplication({
      id: String(data),
      community_id: selectedCommunityId,
      community_name: selectedCommunity?.name || "Your community",
      phone: phone.trim(),
      reason: reason.trim(),
      leadership_experience: experience.trim() || null,
      improvement_plan: improvements.trim(),
      status: "pending",
      review_note: null,
      created_at: new Date().toISOString(),
    });
    setNotice("Your chairman application has been submitted. The SPATDEL administrator will review it.");
    setSubmitting(false);
  }

  const location = (community: ActiveCommunity) =>
    [community.local_government, community.state, community.country].filter(Boolean).join(", ");

  return (
    <main className="min-h-screen bg-[#f4f7f6] text-[#142c28]">
      <header className="border-b border-[#102f46]/10 bg-white">
        <div className="spatdel-page-container flex h-[72px] items-center justify-between">
          <button onClick={() => router.push("/communities")} className="inline-flex items-center gap-2 text-sm font-bold text-[#102f46] hover:text-[#087b62]">
            <ArrowLeft size={17} /> Back to communities
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-[#087b62]">SPATDEL Leadership</span>
        </div>
      </header>

      <div className="spatdel-page-container max-w-4xl py-8 sm:py-12">
        <section className="rounded-[28px] bg-gradient-to-br from-[#102f46] via-[#123e3a] to-[#087b62] p-6 text-white sm:p-9">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-[#9ce6c4]">
            <ShieldCheck size={25} />
          </div>
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-[#9ce6c4]">Community leadership</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Apply to become a chairman.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-white/75">
            Tell us about your community involvement, leadership experience and plans for improving your neighbourhood. Only active members can apply.
          </p>
        </section>

        {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-5 rounded-xl border border-[#087b62]/20 bg-[#e4f5ee] p-3 text-sm text-[#087b62]">{notice}</p>}

        {loading ? (
          <div className="py-16 text-center text-sm text-[#71808a]">Loading your membership details...</div>
        ) : application && application.status !== "rejected" ? (
          <section className="mt-6 rounded-2xl border border-[#dfe9e4] bg-white p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <span className={application.status === "approved" ? "flex h-11 w-11 items-center justify-center rounded-xl bg-[#e4f5ee] text-[#087b62]" : "flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700"}>
                {application.status === "approved" ? <CheckCircle2 size={22} /> : <Clock3 size={22} />}
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#71808a]">Application status</p>
                <h2 className="text-xl font-black capitalize text-[#102f46]">{application.status}</h2>
              </div>
            </div>
            <p className="mt-5 text-sm leading-6 text-[#61736e]">
              Your application for <strong>{application.community_name}</strong> has {application.status === "approved" ? "been approved. An administrator will complete or confirm your community appointment." : "been received and is awaiting administrator review."}
            </p>
            {application.review_note && <p className="mt-4 rounded-xl bg-[#f8f7f2] p-4 text-sm leading-6">Administrator note: {application.review_note}</p>}
            <button onClick={() => router.push("/communities")} className="mt-6 rounded-xl bg-[#102f46] px-5 py-3 text-sm font-bold text-white hover:bg-[#174763]">Return to communities</button>
          </section>
        ) : communities.length === 0 ? (
          <section className="mt-6 rounded-2xl border border-dashed border-[#cbd9d1] bg-white p-8 text-center">
            <ShieldCheck className="mx-auto text-[#087b62]" size={30} />
            <h2 className="mt-3 text-lg font-black text-[#102f46]">Join a community before applying</h2>
            <p className="mt-2 text-sm leading-6 text-[#71808a]">You need an approved, active membership in at least one SPATDEL community before you can apply to become its chairman.</p>
            <button onClick={() => router.push("/communities")} className="mt-5 rounded-xl bg-[#102f46] px-5 py-3 text-sm font-bold text-white hover:bg-[#174763]">Find a community</button>
          </section>
        ) : (
          <form onSubmit={submitApplication} className="mt-6 space-y-6 rounded-2xl border border-[#dfe9e4] bg-white p-6 sm:p-8">
            {application?.status === "rejected" && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="font-bold text-amber-900">Your previous application was not approved.</p>
                {application.review_note && <p className="mt-1 text-sm leading-6 text-amber-800">Administrator feedback: {application.review_note}</p>}
                <p className="mt-1 text-xs text-amber-800">You may update your details and submit a new application.</p>
              </div>
            )}

            <div>
              <h2 className="text-lg font-black text-[#102f46]">Applicant information</h2>
              <p className="mt-1 text-sm text-[#71808a]">Your account details are read from your SPATDEL profile.</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-bold text-[#344b58]">Full name
                  <input value={fullName} readOnly className="mt-1.5 w-full rounded-lg border border-[#102f46]/10 bg-[#f8f7f2] px-3 py-3 text-sm font-medium text-[#61736e]" />
                </label>
                <label className="block text-xs font-bold text-[#344b58]">Email address
                  <input value={email} readOnly className="mt-1.5 w-full rounded-lg border border-[#102f46]/10 bg-[#f8f7f2] px-3 py-3 text-sm font-medium text-[#61736e]" />
                </label>
              </div>
              <label className="mt-4 block text-xs font-bold text-[#344b58]">Contact phone number <span className="text-red-600">*</span>
                <input value={phone} onChange={(event) => setPhone(event.target.value)} required minLength={7} maxLength={30} placeholder="Enter a phone number we can reach you on" className="mt-1.5 w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-3 text-sm outline-none focus:border-[#087b62]" />
              </label>
            </div>

            <div className="border-t border-[#102f46]/10 pt-5">
              <h2 className="text-lg font-black text-[#102f46]">Choose your community</h2>
              <label className="mt-3 block text-xs font-bold text-[#344b58]">Community where you are an active member
                <select value={selectedCommunityId} onChange={(event) => setSelectedCommunityId(event.target.value)} required className="mt-1.5 w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-3 text-sm outline-none focus:border-[#087b62]">
                  <option value="">Select a community</option>
                  {communities.map((community) => <option key={community.id} value={community.id}>{community.name} · {location(community)}</option>)}
                </select>
              </label>
            </div>

            <div className="border-t border-[#102f46]/10 pt-5">
              <h2 className="text-lg font-black text-[#102f46]">Your leadership application</h2>
              <label className="mt-4 block text-xs font-bold text-[#344b58]">Why do you want to become chairman? <span className="text-red-600">*</span>
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} required minLength={20} rows={4} placeholder="Tell us why you want to serve this community..." className="mt-1.5 w-full resize-y rounded-lg border border-[#102f46]/15 bg-white px-3 py-3 text-sm leading-6 outline-none focus:border-[#087b62]" />
              </label>
              <label className="mt-4 block text-xs font-bold text-[#344b58]">Previous leadership or community experience <span className="font-normal text-[#71808a]">(optional)</span>
                <textarea value={experience} onChange={(event) => setExperience(event.target.value)} rows={3} placeholder="Describe any relevant leadership, volunteering or community work..." className="mt-1.5 w-full resize-y rounded-lg border border-[#102f46]/15 bg-white px-3 py-3 text-sm leading-6 outline-none focus:border-[#087b62]" />
              </label>
              <label className="mt-4 block text-xs font-bold text-[#344b58]">What would you improve in this community? <span className="text-red-600">*</span>
                <textarea value={improvements} onChange={(event) => setImprovements(event.target.value)} required minLength={20} rows={4} placeholder="Share practical ideas for making the neighbourhood better..." className="mt-1.5 w-full resize-y rounded-lg border border-[#102f46]/15 bg-white px-3 py-3 text-sm leading-6 outline-none focus:border-[#087b62]" />
              </label>
            </div>

            <label className="flex items-start gap-3 rounded-xl bg-[#f4f7f6] p-4 text-sm leading-6 text-[#344b58]">
              <input type="checkbox" checked={declarationAccepted} onChange={(event) => setDeclarationAccepted(event.target.checked)} className="mt-1 h-4 w-4 accent-[#087b62]" />
              <span>I confirm that the information in this application is accurate and understand that submitting this form does not automatically make me a chairman. Appointment requires administrator approval.</span>
            </label>

            <button type="submit" disabled={submitting || !declarationAccepted} className="w-full rounded-xl bg-[#087b62] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#06644f] disabled:cursor-not-allowed disabled:opacity-50">
              {submitting ? "Submitting application..." : application?.status === "rejected" ? "Resubmit chairman application" : "Submit chairman application"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
