"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock3, MapPin, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Community = { id: string; name: string; description: string | null; local_government: string | null; state: string | null; country: string; status: string };
type Membership = { community_id: string; status: "active" | "pending" | "suspended" };

export default function CommunitiesPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [memberships, setMemberships] = useState<Record<string, Membership["status"]>>({});
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) { router.replace("/login?next=/communities"); return; }
    const [communityResult, membershipResult] = await Promise.all([
      supabase.from("communities").select("id, name, description, local_government, state, country, status").eq("status", "active").order("name"),
      supabase.from("community_memberships").select("community_id, status").eq("member_id", authData.user.id),
    ]);
    if (communityResult.error) setError("Communities could not be loaded. Please refresh and try again.");
    else setCommunities((communityResult.data || []) as Community[]);
    if (membershipResult.error) setError((current) => current || "Your membership status could not be loaded.");
    else setMemberships(Object.fromEntries((membershipResult.data || []).map((row) => [row.community_id, row.status])));
    setLoading(false);
  }, [router, supabase]);

  useEffect(() => { void load(); }, [load]);

  async function requestMembership(community: Community) {
    if (joiningId) return;
    setError("");
    setNotice("");
    setJoiningId(community.id);
    const { data, error: requestError } = await supabase.rpc("spatdel_request_community_membership", { target_community_id: community.id });
    if (requestError) setError(requestError.message || "Your request could not be submitted.");
    else {
      const result = data as string;
      if (result === "request_submitted") {
        setMemberships((current) => ({ ...current, [community.id]: "pending" }));
        setNotice("Your membership request has been sent to the community administrators.");
      } else if (result === "already_member") {
        setMemberships((current) => ({ ...current, [community.id]: "active" }));
        setNotice("You are already a member of this community.");
      } else if (result === "already_pending") {
        setMemberships((current) => ({ ...current, [community.id]: "pending" }));
        setNotice("Your membership request is already awaiting review.");
      } else setNotice("Your request was processed.");
    }
    setJoiningId("");
  }

  return (
    <main className="min-h-screen bg-[#f4f7f6] text-[#142c28]">
      <header className="border-b border-[#102f46]/10 bg-white">
        <div className="spatdel-page-container flex h-[72px] items-center justify-between">
          <button onClick={() => router.push("/community")} className="inline-flex items-center gap-2 text-sm font-bold text-[#102f46] hover:text-[#087b62]"><ArrowLeft size={17}/> Community Pulse</button>
          <span className="text-xs font-bold uppercase tracking-wider text-[#087b62]">SPATDEL Communities</span>
        </div>
      </header>
      <div className="spatdel-page-container py-8 sm:py-10">
        <section className="rounded-[28px] bg-gradient-to-br from-[#102f46] via-[#123e3a] to-[#087b62] p-6 text-white sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9ce6c4]">Find your neighbourhood</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Join your community.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-white/75">Connect with residents, receive local announcements and take part in neighbourhood activities. Membership requests are reviewed by the community administration.</p>
        </section>
        {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-5 rounded-xl border border-[#087b62]/20 bg-[#e4f5ee] p-3 text-sm text-[#087b62]">{notice}</p>}
        <div className="mt-7 flex items-end justify-between gap-3"><div><h2 className="text-xl font-black">Available communities</h2><p className="mt-1 text-sm text-[#71808a]">Choose the neighbourhood where you live.</p></div><span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#61736e]">{communities.length} available</span></div>
        {loading ? <div className="py-16 text-center text-sm text-[#71808a]">Loading communities...</div> : communities.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#cbd9d1] bg-white p-8 text-center"><Users className="mx-auto text-[#087b62]" size={30}/><h3 className="mt-3 font-bold">No active communities yet</h3><p className="mt-1 text-sm text-[#71808a]">New communities will appear here when they are opened by SPATDEL administrators.</p></div>
        ) : <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{communities.map((community) => {
          const status = memberships[community.id];
          const busy = joiningId === community.id;
          return <article key={community.id} className="flex flex-col rounded-2xl border border-[#dfe9e4] bg-white p-5 shadow-[0_8px_28px_rgba(16,47,70,0.04)]">
            <div className="flex items-start justify-between gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#eaf6ef] text-[#087b62]"><Users size={20}/></span>{status === "active" ? <span className="inline-flex items-center gap-1 rounded-full bg-[#e4f5ee] px-2.5 py-1 text-[10px] font-bold text-[#087b62]"><CheckCircle2 size={12}/> Member</span> : status === "pending" ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-700"><Clock3 size={12}/> Request pending</span> : status === "suspended" ? <span className="rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-bold text-red-700">Suspended</span> : <span className="rounded-full bg-[#f3f7f5] px-2.5 py-1 text-[10px] font-bold text-[#61736e]">Open to join</span>}</div>
            <h3 className="mt-4 text-lg font-black text-[#102f46]">{community.name}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#71808a]"><MapPin size={13}/>{[community.local_government, community.state, community.country].filter(Boolean).join(", ")}</p>
            {community.description && <p className="mt-3 line-clamp-3 text-sm leading-6 text-[#61736e]">{community.description}</p>}
            <div className="mt-auto space-y-2 pt-5">{status === "active" ? <><button onClick={() => router.push("/community")} className="w-full rounded-xl border border-[#087b62]/25 px-4 py-3 text-sm font-bold text-[#087b62] hover:bg-[#eaf6ef]">Open Community Pulse</button><button onClick={() => router.push(`/chairman/apply?community=${community.id}`)} className="w-full rounded-xl bg-[#102f46] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#174763]">Apply to become chairman</button></> : status === "pending" ? <button disabled className="w-full cursor-default rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-700">Awaiting approval</button> : status === "suspended" ? <button disabled className="w-full cursor-not-allowed rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-500">Contact an administrator</button> : <button onClick={() => void requestMembership(community)} disabled={busy || !!joiningId} className="w-full rounded-xl bg-[#102f46] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#174763] disabled:opacity-50">{busy ? "Sending request..." : "Request to join"}</button>}</div>
          </article>;
        })}</div>}
      </div>
    </main>
  );
}
