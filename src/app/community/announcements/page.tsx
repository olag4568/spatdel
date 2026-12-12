"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, Building2, CalendarDays, LoaderCircle, Megaphone, Plus, Send, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Community = { id: string; name: string; state: string | null; local_government: string | null; status: string };
type Announcement = { id: string; community_id: string; author_id: string; title: string; body: string; published: boolean; published_at: string | null; created_at: string };

function dateLabel(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export default function CommunityAnnouncementsPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("");
  const [communities, setCommunities] = useState<Community[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [selectedCommunity, setSelectedCommunity] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [showComposer, setShowComposer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (id: string, userRole: string) => {
    setError("");
    let communityQuery = supabase.from("communities").select("id,name,state,local_government,status").eq("status", "active").order("name");
    if (userRole === "chairman") {
      const { data: assignments, error: assignmentError } = await supabase.from("community_chairmen").select("community_id").eq("chairman_id", id);
      if (assignmentError) {
        setError("Your community assignments could not be loaded.");
        setLoading(false);
        return;
      }
      const ids = (assignments || []).map((row) => row.community_id);
      communityQuery = ids.length ? communityQuery.in("id", ids) : communityQuery.eq("id", "00000000-0000-0000-0000-000000000000");
    }
    const { data: communityRows, error: communityError } = await communityQuery;
    if (communityError) {
      setError("Community directory could not be loaded.");
      setLoading(false);
      return;
    }
    const availableCommunities = (communityRows || []) as Community[];
    setCommunities(availableCommunities);
    if (availableCommunities.length && !selectedCommunity) setSelectedCommunity(availableCommunities[0].id);

    const { data: announcementRows, error: announcementError } = await supabase
      .from("community_announcements")
      .select("id,community_id,author_id,title,body,published,published_at,created_at")
      .order("published_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(100);
    if (announcementError) setError("Announcements could not be loaded. Please refresh and try again.");
    else setAnnouncements((announcementRows || []) as Announcement[]);
    setLoading(false);
  }, [supabase, selectedCommunity]);

  useEffect(() => {
    let active = true;
    async function init() {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      if (!data.user) { router.replace("/login?next=/community/announcements"); return; }
      setUserId(data.user.id);
      const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
      if (!active) return;
      if (profileError || !profile) { router.replace("/"); return; }
      setRole(profile.role || "");
      await load(data.user.id, profile.role || "");
    }
    void init();
    return () => { active = false; };
  }, [router, supabase, load]);

  const canPublish = role === "admin" || role === "chairman";
  const communityName = (id: string) => communities.find((item) => item.id === id)?.name || "SPATDEL community";

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!userId || !selectedCommunity || cleanTitle.length < 3 || cleanBody.length < 10 || saving) return;
    setSaving(true); setError(""); setNotice("");
    const { error: insertError } = await supabase.from("community_announcements").insert({
      community_id: selectedCommunity,
      author_id: userId,
      title: cleanTitle,
      body: cleanBody,
      published: true,
      published_at: new Date().toISOString(),
    });
    setSaving(false);
    if (insertError) { setError("Your announcement could not be published. Confirm that you are assigned to this community."); return; }
    setTitle(""); setBody(""); setShowComposer(false);
    setNotice("Your announcement has been published.");
    await load(userId, role);
  }

  async function removeAnnouncement(item: Announcement) {
    if (role !== "admin" && role !== "chairman") return;
    if (!window.confirm("Delete this community announcement?")) return;
    setDeletingId(item.id); setError(""); setNotice("");
    const { error: deleteError } = await supabase.from("community_announcements").delete().eq("id", item.id);
    setDeletingId("");
    if (deleteError) { setError("This announcement could not be deleted."); return; }
    setAnnouncements((current) => current.filter((row) => row.id !== item.id));
    setNotice("Announcement deleted.");
  }

  return (
    <main className="min-h-screen bg-[#f5f8f6] text-[#102f46]">
      <header className="border-b border-[#e5ebe8] bg-white">
        <div className="spatdel-page-container flex h-[72px] items-center justify-between">
          <button onClick={() => router.push(role === "chairman" ? "/chairman" : "/community")} className="inline-flex items-center gap-2 text-sm font-bold text-[#52675e] hover:text-[#087b62]"><ArrowLeft size={18} /> Back</button>
          <button onClick={() => router.push("/notifications")} className="inline-flex items-center gap-2 text-sm font-bold text-[#087b62]"><Bell size={17} /> Notifications</button>
        </div>
      </header>
      <section className="spatdel-page-container py-8 sm:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.18em] text-[#087b62]"><Megaphone size={14} /> Community information</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Announcements</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#687987]">Important notices and updates from your SPATDEL communities.</p>
          </div>
          {canPublish && communities.length > 0 && <button onClick={() => setShowComposer((value) => !value)} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#087b62] px-5 py-3 text-sm font-bold text-white hover:bg-[#066b55]"><Plus size={17} /> {showComposer ? "Close composer" : "Publish announcement"}</button>}
        </div>
        {notice && <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{notice}</div>}
        {error && <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        {showComposer && canPublish && <form onSubmit={publish} className="mt-6 rounded-3xl border border-[#dce7e0] bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-5"><h2 className="text-lg font-extrabold">Create a community notice</h2><p className="mt-1 text-sm text-[#687987]">Published notices are visible to signed-in members and generate inbox notifications for active community members.</p></div>
          <label className="mb-2 block text-sm font-bold" htmlFor="announcement-community">Community</label>
          <select id="announcement-community" value={selectedCommunity} onChange={(event) => setSelectedCommunity(event.target.value)} required className="mb-4 w-full rounded-xl border border-[#d8e2dc] bg-white px-4 py-3 text-sm outline-none focus:border-[#087b62]">
            {communities.map((community) => <option key={community.id} value={community.id}>{community.name}{community.local_government ? " · " + community.local_government : ""}</option>)}
          </select>
          <label className="mb-2 block text-sm font-bold" htmlFor="announcement-title">Announcement title</label>
          <input id="announcement-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={140} minLength={3} required placeholder="e.g. Community sanitation exercise" className="mb-4 w-full rounded-xl border border-[#d8e2dc] px-4 py-3 text-sm outline-none focus:border-[#087b62]" />
          <label className="mb-2 block text-sm font-bold" htmlFor="announcement-body">Details</label>
          <textarea id="announcement-body" value={body} onChange={(event) => setBody(event.target.value)} maxLength={5000} minLength={10} required rows={5} placeholder="Share the date, time, location and any important instructions..." className="w-full resize-y rounded-xl border border-[#d8e2dc] px-4 py-3 text-sm leading-6 outline-none focus:border-[#087b62]" />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[#7b8982]">Announcements publish immediately.</p><button type="submit" disabled={saving || !selectedCommunity || title.trim().length < 3 || body.trim().length < 10} className="inline-flex items-center gap-2 rounded-full bg-[#102f46] px-5 py-3 text-sm font-bold text-white disabled:opacity-50"><Send size={15} /> {saving ? "Publishing..." : "Publish notice"}</button></div>
        </form>}

        <div className="mt-7 flex items-center gap-2 text-sm font-bold text-[#52675e]"><Building2 size={17} /> {announcements.length} announcement{announcements.length === 1 ? "" : "s"}</div>
        <div className="mt-4 space-y-4">
          {loading ? <div className="rounded-3xl border border-[#dce7e0] bg-white py-16 text-center text-sm text-[#687987]"><LoaderCircle className="mx-auto mb-3 h-6 w-6 animate-spin" />Loading announcements...</div>
            : announcements.length === 0 ? <div className="rounded-3xl border border-[#dce7e0] bg-white px-6 py-16 text-center"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e8f4ed] text-[#087b62]"><Megaphone size={25} /></span><h2 className="mt-4 text-lg font-extrabold">No announcements yet</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#687987]">Published community notices will appear here when they are available.</p>{canPublish && communities.length === 0 && <p className="mt-3 text-xs text-[#8a969f]">No active community is assigned to your account yet.</p>}</div>
            : announcements.map((item) => <article key={item.id} className="rounded-3xl border border-[#dce7e0] bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#087b62]"><Building2 size={13} /> {communityName(item.community_id)}</p><h2 className="mt-2 text-lg font-extrabold sm:text-xl">{item.title}</h2></div>{canPublish && <button onClick={() => void removeAnnouncement(item)} disabled={deletingId === item.id} aria-label="Delete announcement" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-red-100 text-red-600 hover:bg-red-50 disabled:opacity-40"><Trash2 size={16} /></button>}</div>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-[#586b63]">{item.body}</p>
              <div className="mt-5 flex items-center gap-2 border-t border-[#edf1ee] pt-4 text-xs font-semibold text-[#87938d]"><CalendarDays size={14} /> Published {dateLabel(item.published_at || item.created_at)}</div>
            </article>)}
        </div>
      </section>
      <footer className="border-t border-[#dfe4e7] bg-[#102f46] px-5 py-7 text-center text-xs text-[#b9c8d2]">© 2026 SPATDEL. Smart Property &amp; Community.</footer>
    </main>
  );
}
