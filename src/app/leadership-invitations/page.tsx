"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, CheckCircle2, Clock3, LoaderCircle, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Invitation = {
  appointment_id: string; community_id: string; community_name: string; position_key: string;
  position_title: string; status: "invited" | "active" | "declined" | "revoked";
  invitation_note: string | null; invited_at: string; invited_by_name: string;
};

export default function LeadershipInvitationsPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [items, setItems] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setError("");
    const { data, error: loadError } = await supabase.rpc("spatdel_get_my_leadership_invitations");
    if (loadError) { setError(loadError.message); setItems([]); }
    else setItems((data || []) as Invitation[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    let active = true;
    async function init() {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      if (!data.user) { router.replace("/login"); return; }
      await load();
    }
    void init();
    return () => { active = false; };
  }, [load, router, supabase]);

  async function respond(item: Invitation, accept: boolean) {
    if (busy) return;
    setBusy(item.appointment_id); setError(""); setSuccess("");
    const { error: responseError } = await supabase.rpc("spatdel_respond_leadership_invitation", {
      p_appointment_id: item.appointment_id, p_accept: accept
    });
    if (responseError) setError(responseError.message);
    else { setSuccess(accept ? "You accepted the leadership appointment." : "You declined the leadership invitation."); await load(); }
    setBusy("");
  }

  function statusClass(status: Invitation["status"]) {
    if (status === "active") return "bg-emerald-50 text-emerald-700";
    if (status === "invited") return "bg-amber-50 text-amber-700";
    if (status === "declined") return "bg-slate-100 text-slate-600";
    return "bg-rose-50 text-rose-700";
  }

  return (
    <main className="min-h-screen bg-[#f4f7f5] text-[#17352c]">
      <header className="border-b border-[#e0e9e3] bg-white"><div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4"><button onClick={() => router.push("/notifications")} className="inline-flex items-center gap-2 text-sm font-bold text-slate-600"><ArrowLeft size={18}/> Notifications</button><span className="inline-flex items-center gap-2 text-sm font-extrabold text-emerald-800"><Bell size={18}/> Leadership invitations</span></div></header>
      <section className="mx-auto max-w-5xl px-5 py-9">
        <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-emerald-700">Your community opportunities</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Leadership invitations</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Review invitations from your community chairman. Accepting an invitation activates your community leadership appointment.</p>
        {error && <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
        {success && <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div>}
        <div className="mt-7 space-y-4">
          {loading ? <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500"><LoaderCircle className="mx-auto mb-2 animate-spin"/>Loading invitations…</div>
          : items.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center"><Bell size={28} className="mx-auto text-emerald-700"/><h2 className="mt-4 font-bold">No leadership invitations yet</h2><p className="mt-2 text-sm text-slate-500">When a chairman invites you to serve in a community position, the invitation will appear here.</p></div>
          : items.map((item) => <article key={item.appointment_id} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-wide text-emerald-700">{item.community_name}</p><h2 className="mt-1 text-xl font-black">{item.position_title}</h2><p className="mt-1 text-sm text-slate-500">Invited by {item.invited_by_name || "Community chairman"} · {new Date(item.invited_at).toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric"})}</p></div><span className={"rounded-full px-3 py-1.5 text-xs font-extrabold capitalize " + statusClass(item.status)}>{item.status}</span></div>
            {item.invitation_note && <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">{item.invitation_note}</p>}
            {item.status === "invited" ? <div className="mt-5 flex flex-wrap gap-2"><button onClick={() => void respond(item,true)} disabled={Boolean(busy)} className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy === item.appointment_id ? <LoaderCircle size={16} className="animate-spin"/> : <CheckCircle2 size={16}/>} Accept invitation</button><button onClick={() => void respond(item,false)} disabled={Boolean(busy)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 disabled:opacity-50"><XCircle size={16}/> Decline</button></div>
            : item.status === "active" ? <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-700"><CheckCircle2 size={17}/> Your appointment is active in this community.</p>
            : item.status === "revoked" ? <p className="mt-4 text-sm text-rose-700">This invitation or appointment is no longer active.</p>
            : <p className="mt-4 text-sm text-slate-500">You declined this invitation.</p>}
          </article>)}
        </div>
        <div className="mt-7 flex justify-center"><button onClick={() => router.push("/account")} className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold">Return to dashboard</button></div>
      </section>
    </main>
  );
}
