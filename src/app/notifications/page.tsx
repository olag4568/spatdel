"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, Check, CheckCheck, Home, MessageCircle, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Notice = {
  id: string; type: "property_review" | "new_message" | "community_announcement" | "system";
  title: string; body: string; href: string; read_at: string | null; created_at: string;
};
type Filter = "all" | "unread";

function IconFor({ type }: { type: Notice["type"] }) {
  if (type === "property_review") return <Home size={20} />;
  if (type === "new_message") return <MessageCircle size={20} />;
  if (type === "community_announcement") return <Users size={20} />;
  return <ShieldCheck size={20} />;
}
function timeLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const mins = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  if (mins < 10080) return `${Math.floor(mins / 1440)}d ago`;
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export default function NotificationsPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [userId, setUserId] = useState("");
  const [items, setItems] = useState<Notice[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (id: string, quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase.from("spatdel_notifications")
      .select("id,type,title,body,href,read_at,created_at")
      .eq("user_id", id).order("created_at", { ascending: false }).limit(100);
    if (queryError) {
      console.error("Failed to load notifications:", queryError);
      setError("Notifications could not be loaded. Please refresh and try again.");
      setItems([]);
    } else setItems((data ?? []) as Notice[]);
    setLoading(false);
    setRefreshing(false);
  }, [supabase]);

  useEffect(() => {
    let active = true;
    async function init() {
      const { data, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      if (authError || !data.user) { router.replace("/login"); return; }
      setUserId(data.user.id);
      await load(data.user.id);
    }
    void init();
    return () => { active = false; };
  }, [load, router, supabase]);

  const unread = useMemo(() => items.filter((item) => !item.read_at).length, [items]);
  const visible = useMemo(() => filter === "unread" ? items.filter((item) => !item.read_at) : items, [filter, items]);

  async function markRead(item: Notice) {
    if (!userId || item.read_at || busy) return;
    setBusy(item.id);
    const readAt = new Date().toISOString();
    const { error: updateError } = await supabase.from("spatdel_notifications").update({ read_at: readAt }).eq("id", item.id).eq("user_id", userId);
    if (updateError) setError("That notification could not be updated. Please try again.");
    else setItems((current) => current.map((row) => row.id === item.id ? { ...row, read_at: readAt } : row));
    setBusy("");
  }

  async function markAllRead() {
    if (!userId || !unread || busy) return;
    setBusy("all");
    const readAt = new Date().toISOString();
    const { error: updateError } = await supabase.from("spatdel_notifications").update({ read_at: readAt }).eq("user_id", userId).is("read_at", null);
    if (updateError) setError("Notifications could not be updated. Please try again.");
    else setItems((current) => current.map((row) => row.read_at ? row : { ...row, read_at: readAt }));
    setBusy("");
  }

  async function openItem(item: Notice) {
    if (!item.read_at) await markRead(item);
    const routes = ["/my-properties", "/messages", "/community", "/account"];
    router.push(routes.includes(item.href) ? item.href : "/account");
  }

  return (
    <main className="min-h-screen bg-[#f5f8f6] text-[#102f46]">
      <header className="sticky top-0 z-40 border-b border-[#e5ebe8] bg-white/95 backdrop-blur-xl">
        <div className="spatdel-page-container flex h-[72px] items-center justify-between">
          <button onClick={() => router.push("/account")} className="inline-flex items-center gap-2 text-sm font-bold text-[#52675e] hover:text-[#087b62]"><ArrowLeft size={18} /> Dashboard</button>
          <button onClick={() => router.push("/")} className="inline-flex items-center gap-2 text-sm font-bold text-[#087b62]"><Home size={17} /> <span className="hidden sm:inline">Find homes</span></button>
        </div>
      </header>
      <section className="spatdel-page-container py-8 sm:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#087b62]">Your activity</p><h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Notifications</h1><p className="mt-2 max-w-xl text-sm leading-6 text-[#687987]">Property review decisions, new messages and important SPATDEL updates.</p></div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => { setRefreshing(true); void load(userId, true); }} disabled={!userId || refreshing} className="inline-flex items-center gap-2 rounded-full border border-[#d8e2dc] bg-white px-4 py-2.5 text-sm font-bold disabled:opacity-50"><RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /> Refresh</button>
            <button onClick={() => void markAllRead()} disabled={!unread || Boolean(busy)} className="inline-flex items-center gap-2 rounded-full bg-[#087b62] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-45"><CheckCheck size={15} /> Mark all read</button>
          </div>
        </div>
        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#dce7e0] bg-white p-4"><p className="text-xs font-semibold text-[#718078]">Total notifications</p><p className="mt-1 text-2xl font-black tabular-nums">{items.length}</p></div>
          <div className="rounded-2xl border border-[#dce7e0] bg-white p-4"><p className="text-xs font-semibold text-[#718078]">Unread</p><p className="mt-1 text-2xl font-black tabular-nums text-[#087b62]">{unread}</p></div>
          <div className="rounded-2xl border border-[#dce7e0] bg-white p-4"><p className="text-xs font-semibold text-[#718078]">Latest update</p><p className="mt-2 text-sm font-bold">{items[0] ? timeLabel(items[0].created_at) : "No activity yet"}</p></div>
        </div>
        <div className="mt-8 flex items-center justify-between gap-3">
          <div className="flex rounded-full border border-[#dce7e0] bg-white p-1">
            <button onClick={() => setFilter("all")} className={`rounded-full px-4 py-2 text-xs font-bold ${filter === "all" ? "bg-[#102f46] text-white" : "text-[#687987]"}`}>All activity</button>
            <button onClick={() => setFilter("unread")} className={`rounded-full px-4 py-2 text-xs font-bold ${filter === "unread" ? "bg-[#102f46] text-white" : "text-[#687987]"}`}>Unread ({unread})</button>
          </div>
          <span className="hidden text-xs font-semibold text-[#8a969f] sm:inline">Newest first</span>
        </div>
        {error && <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <div className="mt-5 space-y-3">
          {loading ? <div className="rounded-3xl border border-[#dce7e0] bg-white px-6 py-16 text-center text-sm text-[#687987]">Loading notifications...</div>
            : visible.length === 0 ? <div className="rounded-3xl border border-[#dce7e0] bg-white px-6 py-16 text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e8f4ed] text-[#087b62]"><Bell size={25} /></div><h2 className="mt-4 text-lg font-extrabold">{filter === "unread" ? "You're all caught up" : "Nothing to notify you about yet"}</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#687987]">New property review updates and messages will appear here.</p>{filter === "all" && <button onClick={() => router.push("/")} className="mt-5 rounded-full bg-[#087b62] px-5 py-2.5 text-sm font-bold text-white">Explore properties</button>}</div>
            : visible.map((item) => <article key={item.id} className={`rounded-2xl border bg-white p-4 sm:p-5 ${item.read_at ? "border-[#e1e9e4]" : "border-[#a9d4bf] shadow-[0_5px_20px_rgba(8,123,98,0.06)]"}`}><div className="flex items-start gap-3 sm:gap-4"><div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.type === "property_review" ? "bg-[#e8f4ed] text-[#087b62]" : item.type === "new_message" ? "bg-[#e8f0f4] text-[#102f46]" : "bg-[#fff4d6] text-[#9a7010]"}`}><IconFor type={item.type} /></div><button onClick={() => void openItem(item)} className="min-w-0 flex-1 text-left"><div className="flex flex-wrap items-center gap-2"><h2 className="font-bold">{item.title}</h2>{!item.read_at && <span className="rounded-full bg-[#e8f4ed] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[#087b62]">New</span>}</div><p className="mt-1 text-sm leading-6 text-[#687987]">{item.body}</p><p className="mt-2 text-xs font-semibold text-[#8a969f]">{timeLabel(item.created_at)} · {new Date(item.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</p></button>{!item.read_at && <button onClick={() => void markRead(item)} disabled={Boolean(busy)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#dce7e0] text-[#087b62] hover:bg-[#e8f4ed] disabled:opacity-40" aria-label="Mark notification as read"><Check size={16} /></button>}</div></article>)}
        </div>
        <div className="mt-8 flex justify-center"><button onClick={() => router.push("/account")} className="rounded-full border border-[#d8e2dc] bg-white px-5 py-2.5 text-sm font-bold text-[#52675e]">Back to dashboard</button></div>
      </section>
      <footer className="border-t border-[#dfe4e7] bg-[#102f46] px-5 py-7 text-center text-xs text-[#b9c8d2]">© {new Date().getFullYear()} SPATDEL. Smart Property &amp; Community.</footer>
    </main>
  );
}
