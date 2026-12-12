"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Crown, LoaderCircle, Plus, RefreshCw, Search, ShieldCheck, UserRound, Users, X, CheckCircle2, Clock3, Ban } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Community = { id: string; name: string; state: string | null; local_government: string | null };
type TeamMember = { appointment_id: string; member_id: string; full_name: string; email: string | null; avatar_url: string | null; position_key: string; position_title: string; status: "invited" | "active" | "declined" | "revoked"; invitation_note: string | null; invited_at: string; responded_at: string | null };
type Candidate = { member_id: string; full_name: string; email: string | null; avatar_url: string | null };
const positions = [
  { value: "vice_chairman", label: "Vice Chairman" }, { value: "secretary", label: "Secretary" },
  { value: "treasurer", label: "Treasurer" }, { value: "welfare_officer", label: "Welfare Officer" },
  { value: "public_relations_officer", label: "Public Relations Officer" }, { value: "environmental_officer", label: "Environmental Officer" },
  { value: "security_coordinator", label: "Security Coordinator" }, { value: "youth_coordinator", label: "Youth Coordinator" }
];

export default function ChairmanLeadershipPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [communities, setCommunities] = useState<Community[]>([]);
  const [communityId, setCommunityId] = useState("");
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [memberId, setMemberId] = useState("");
  const [position, setPosition] = useState("secretary");
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  const loadTeam = useCallback(async (id: string, quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    const results = await Promise.all([
      supabase.rpc("spatdel_chairman_list_team", { p_community_id: id }),
      supabase.rpc("spatdel_chairman_list_candidates", { p_community_id: id })
    ]);
    if (results[0].error || results[1].error) {
      setError(results[0].error?.message || results[1].error?.message || "The leadership team could not be loaded.");
      setTeam([]); setCandidates([]);
    } else {
      setTeam((results[0].data || []) as TeamMember[]);
      setCandidates((results[1].data || []) as Candidate[]);
    }
    setLoading(false); setRefreshing(false);
  }, [supabase]);

  useEffect(() => {
    let active = true;
    async function init() {
      const { data: auth } = await supabase.auth.getUser();
      if (!active) return;
      if (!auth.user) { router.replace("/login"); return; }
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", auth.user.id).single();
      if (!active) return;
      if (profile?.role !== "chairman") { router.replace(profile?.role === "admin" ? "/admin" : "/"); return; }
      const { data: assignments, error: assignmentError } = await supabase.from("community_chairmen").select("community_id").eq("chairman_id", auth.user.id);
      if (!active) return;
      if (assignmentError || !assignments?.length) { setError("No community leadership assignment is available for this account."); setLoading(false); return; }
      const ids = assignments.map((row) => row.community_id);
      const { data: rows, error: communityError } = await supabase.from("communities").select("id,name,state,local_government").in("id", ids);
      if (!active) return;
      if (communityError || !rows?.length) { setError("Your assigned community could not be loaded."); setLoading(false); return; }
      setCommunities(rows as Community[]); setCommunityId(rows[0].id);
      await loadTeam(rows[0].id);
    }
    void init();
    return () => { active = false; };
  }, [loadTeam, router, supabase]);

  const activeCount = useMemo(() => team.filter((item) => item.status === "active").length, [team]);
  const pendingCount = useMemo(() => team.filter((item) => item.status === "invited").length, [team]);
  const filteredCandidates = useMemo(() => {
    const term = search.trim().toLowerCase();
    return candidates.filter((candidate) => !term || candidate.full_name.toLowerCase().includes(term) || (candidate.email || "").toLowerCase().includes(term));
  }, [candidates, search]);

  async function inviteMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!communityId || !memberId || busy) return;
    setBusy(true); setError(""); setSuccess("");
    const { error: inviteError } = await supabase.rpc("spatdel_chairman_invite_team_member", {
      p_community_id: communityId, p_member_id: memberId, p_position_key: position, p_invitation_note: note.trim() || null
    });
    if (inviteError) setError(inviteError.message);
    else { setSuccess("Invitation sent. The member will be added after accepting."); setShowInvite(false); setMemberId(""); setNote(""); setSearch(""); await loadTeam(communityId, true); }
    setBusy(false);
  }

  async function revokeAppointment(item: TeamMember) {
    if (!window.confirm("Withdraw the " + item.position_title + " appointment for " + item.full_name + "?")) return;
    setBusy(true); setError(""); setSuccess("");
    const { error: revokeError } = await supabase.rpc("spatdel_chairman_revoke_team_appointment", { p_appointment_id: item.appointment_id });
    if (revokeError) setError(revokeError.message);
    else { setSuccess("The appointment has been withdrawn."); await loadTeam(communityId, true); }
    setBusy(false);
  }

  function statusClass(status: TeamMember["status"]) {
    if (status === "active") return "bg-emerald-50 text-emerald-700";
    if (status === "invited") return "bg-amber-50 text-amber-700";
    if (status === "declined") return "bg-slate-100 text-slate-600";
    return "bg-rose-50 text-rose-700";
  }

  return (
    <main className="min-h-screen bg-[#f4f7f5] text-[#17352c]">
      <header className="border-b border-[#e0e9e3] bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
        <button onClick={() => router.push("/chairman")} className="inline-flex items-center gap-2 text-sm font-bold text-slate-600"><ArrowLeft size={18}/> Chairman dashboard</button>
        <span className="inline-flex items-center gap-2 text-sm font-extrabold text-emerald-800"><Crown size={19}/> SPATDEL Leadership</span>
      </div></header>
      <div className="mx-auto max-w-7xl px-5 py-8">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div><p className="text-xs font-extrabold uppercase tracking-[0.18em] text-emerald-700">Community administration</p><h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Leadership team</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Invite active residents into community leadership positions. Each person must accept before their appointment becomes active.</p></div>
          <div className="flex flex-wrap gap-2">
            {communities.length > 1 && <select value={communityId} onChange={(event) => { setCommunityId(event.target.value); void loadTeam(event.target.value); }} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold">{communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
            <button onClick={() => { setRefreshing(true); void loadTeam(communityId, true); }} disabled={!communityId || refreshing} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold disabled:opacity-50"><RefreshCw size={16} className={refreshing ? "animate-spin" : ""}/> Refresh</button>
            <button onClick={() => setShowInvite(true)} disabled={!candidates.length} className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Plus size={17}/> Invite member</button>
          </div>
        </div>
        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#e0e9e3] bg-white p-5"><div className="flex items-center gap-2 text-sm font-semibold text-slate-500"><Users size={17}/> Team members</div><p className="mt-2 text-3xl font-black">{team.length}</p></div>
          <div className="rounded-2xl border border-[#e0e9e3] bg-white p-5"><div className="flex items-center gap-2 text-sm font-semibold text-slate-500"><CheckCircle2 size={17}/> Active appointments</div><p className="mt-2 text-3xl font-black text-emerald-700">{activeCount}</p></div>
          <div className="rounded-2xl border border-[#e0e9e3] bg-white p-5"><div className="flex items-center gap-2 text-sm font-semibold text-slate-500"><Clock3 size={17}/> Awaiting response</div><p className="mt-2 text-3xl font-black text-amber-600">{pendingCount}</p></div>
        </div>
        <section className="mt-7 rounded-3xl border border-[#e0e9e3] bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold">Appointments</h2><p className="mt-1 text-sm text-slate-500">Leadership roles for {communities.find((item) => item.id === communityId)?.name || "your community"}.</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800"><ShieldCheck size={14} className="mr-1 inline"/> Community-scoped roles</span></div>
          {error && <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
          {success && <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div>}
          {loading ? <div className="py-16 text-center text-sm text-slate-500"><LoaderCircle className="mx-auto mb-2 animate-spin"/>Loading leadership team…</div>
          : team.length === 0 ? <div className="py-16 text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800"><Crown size={25}/></div><h3 className="mt-4 font-bold">Your team starts here</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">Invite active community members to help coordinate resident welfare, communication and neighbourhood development.</p><button onClick={() => setShowInvite(true)} disabled={!candidates.length} className="mt-5 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Invite your first team member</button></div>
          : <div className="mt-5 divide-y divide-slate-100">{team.map((item) => <article key={item.appointment_id} className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-center gap-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800"><UserRound size={22}/></div><div className="min-w-0"><h3 className="truncate font-bold">{item.full_name}</h3><p className="truncate text-sm text-slate-500">{item.email || "SPATDEL member"}</p><p className="mt-1 text-sm font-semibold text-emerald-800">{item.position_title}</p></div></div><div className="flex flex-wrap items-center gap-3 sm:justify-end"><span className={"rounded-full px-3 py-1.5 text-xs font-extrabold capitalize " + statusClass(item.status)}>{item.status}</span>{(item.status === "active" || item.status === "invited") && <button onClick={() => void revokeAppointment(item)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Ban size={14}/>{item.status === "invited" ? "Withdraw invite" : "Remove"}</button>}</div></article>)}</div>}
          {!loading && candidates.length === 0 && <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-500">There are currently no eligible active members available to invite. Members must have active community membership and cannot already hold a leadership appointment.</p>}
        </section>
      </div>
      {showInvite && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowInvite(false); }}>
        <form onSubmit={inviteMember} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-7">
          <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">New appointment</p><h2 className="mt-1 text-2xl font-black">Invite a team member</h2><p className="mt-2 text-sm leading-6 text-slate-500">Choose an active resident and the position you want to offer.</p></div><button type="button" onClick={() => setShowInvite(false)} className="rounded-full p-2 text-slate-500 hover:bg-slate-100" aria-label="Close"><X size={20}/></button></div>
          <label className="mt-6 block text-sm font-bold">Find a community member</label><div className="relative mt-2"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or email" className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-3 text-sm outline-none focus:border-emerald-600"/></div>
          <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-slate-200">{filteredCandidates.length ? filteredCandidates.map((candidate) => <button type="button" key={candidate.member_id} onClick={() => setMemberId(candidate.member_id)} className={"flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-3 text-left last:border-0 hover:bg-emerald-50 " + (memberId === candidate.member_id ? "bg-emerald-50" : "")}><span className="min-w-0"><span className="block truncate text-sm font-bold">{candidate.full_name}</span><span className="block truncate text-xs text-slate-500">{candidate.email || "Active community member"}</span></span>{memberId === candidate.member_id && <CheckCircle2 size={18} className="shrink-0 text-emerald-700"/>}</button>) : <p className="px-4 py-5 text-center text-sm text-slate-500">No eligible members found.</p>}</div>
          <label className="mt-5 block text-sm font-bold" htmlFor="leadership-position">Leadership position</label><select id="leadership-position" value={position} onChange={(event) => setPosition(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">{positions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
          <label className="mt-5 block text-sm font-bold" htmlFor="leadership-note">Invitation note <span className="font-normal text-slate-400">(optional)</span></label><textarea id="leadership-note" value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={300} placeholder="Add a short message explaining the appointment…" className="mt-2 w-full resize-y rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-emerald-600"/>
          <div className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">The member will receive a SPATDEL notification. The appointment only becomes active after they accept the invitation.</div>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setShowInvite(false)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold">Cancel</button><button type="submit" disabled={!memberId || busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy && <LoaderCircle size={16} className="animate-spin"/>} Send invitation</button></div>
        </form>
      </div>}
    </main>
  );
}
