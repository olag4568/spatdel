"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ArrowLeft, CalendarDays, Check, CheckCheck, Clock3, ImagePlus, LoaderCircle, MessageCircle, MessagesSquare, Send, ShieldAlert, Smile, Users, X } from "lucide-react";

type Profile = { id: string; full_name?: string | null; username?: string | null; role?: string | null; avatar_url?: string | null; community_label?: string | null };
type Post = { id: string; author_id: string; body: string; image_url?: string | null; created_at: string };
type Comment = { id: string; post_id: string; author_id: string; body: string; created_at: string };
type ChatMessage = { id: string; author_id: string; body: string; created_at: string; reply_to_id?: string | null; property_image_url?: string | null; property_type?: string | null; property_location?: string | null; property_budget?: string | null; property_question?: string | null };
type MessageRead = { message_id: string; user_id: string; read_at: string };

export default function CommunityPage() {
  const router = useRouter();
  const supabase = createClient();
  const [userId, setUserId] = useState("");
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [currentRole, setCurrentRole] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageReads, setMessageReads] = useState<Record<string, MessageRead[]>>({});
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [expandedPost, setExpandedPost] = useState("");
  const [postDraft, setPostDraft] = useState("");
  const [editingPostId, setEditingPostId] = useState("");
  const [postImage, setPostImage] = useState<File | null>(null);
  const [postImagePreview, setPostImagePreview] = useState("");
  const imageInputRef = useRef<HTMLInputElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollChatRef = useRef(true);
  const previousMessageCountRef = useRef(0);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [emojiPickerPost, setEmojiPickerPost] = useState("");
  const [markedReadIds, setMarkedReadIds] = useState<string[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [editingMessageId, setEditingMessageId] = useState("");
  const [editingMessageDraft, setEditingMessageDraft] = useState("");
  const [propertyImage, setPropertyImage] = useState<File | null>(null);
  const [propertyPreview, setPropertyPreview] = useState("");
  const [propertyType, setPropertyType] = useState("Apartment");
  const [propertyLocation, setPropertyLocation] = useState("");
  const [propertyBudget, setPropertyBudget] = useState("");
  const [propertyQuestion, setPropertyQuestion] = useState("");
  const [showPropertyInquiry, setShowPropertyInquiry] = useState(false);
  const propertyInputRef = useRef<HTMLInputElement>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [tab, setTab] = useState<"posts" | "chat">("posts");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadProfiles = useCallback(async (ids: string[]) => {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (!unique.length) return;
    const { data } = await supabase.from("profiles").select("id, full_name, username, role, avatar_url").in("id", unique);
    if (!data) return;
    const chairIds = data.filter((p) => p.role === "chairman").map((p) => p.id);
    const labels: Record<string, string> = {};
    if (chairIds.length) {
      const { data: assignments } = await supabase.from("community_chairmen").select("chairman_id, communities(name, country, state, local_government)").in("chairman_id", chairIds);
      for (const assignment of (assignments || []) as any[]) {
        const community = Array.isArray(assignment.communities) ? assignment.communities[0] : assignment.communities;
        if (community) labels[assignment.chairman_id] = [community.name, community.local_government, community.state, community.country].filter(Boolean).join(" · ");
      }
    }
    setProfiles((current) => ({ ...current, ...Object.fromEntries(data.map((p) => [p.id, { ...(p as Profile), community_label: labels[p.id] || current[p.id]?.community_label || null }])) }));
  }, []);

  const loadPosts = useCallback(async () => {
    const { data, error: loadError } = await supabase.from("spatdel_community_posts").select("id, author_id, body, image_url, created_at").order("created_at", { ascending: false }).limit(50);
    if (loadError) { setError(`Could not load community posts: ${loadError.message}. In Supabase SQL Editor, run the Community Pulse migration and 20261022000000_community_post_access_and_images.sql, then refresh this page.`); return; }
    const rows = (data || []) as Post[];
    setPosts(rows);
    await loadProfiles(rows.map((p) => p.author_id));
  }, [loadProfiles]);

  const loadMessages = useCallback(async () => {
    const { data, error: loadError } = await supabase.from("spatdel_community_messages") .select("id, author_id, body, created_at, reply_to_id, property_image_url, property_type, property_location, property_budget, property_question").order("created_at", { ascending: false }).limit(100);
    if (loadError) { setError("Could not load the live room. Check the Community Pulse SQL migration."); return; }
    const rows = ((data || []) as ChatMessage[]).reverse();
    setMessages(rows);
    await loadProfiles(rows.map((m) => m.author_id));
  }, [loadProfiles]);

  useEffect(() => {
    let active = true;
    async function start() {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      if (!data.user) { router.replace("/login?next=/community"); return; }
      const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
      if (!active) return;
      if (profileError || !profile) {
        router.replace("/");
        return;
      }
      setUserId(data.user.id);
      setCurrentRole(profile.role || "");
      if (!["admin", "chairman"].includes(profile.role || "")) setTab("chat");
      await Promise.all([loadPosts(), loadMessages()]);
      if (active) setLoading(false);
    }
    void start();
    const timer = setInterval(() => { void loadPosts(); void loadMessages(); }, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [router, loadPosts, loadMessages]);

  useEffect(() => {
    const container = chatScrollRef.current;
    if (!container || tab !== "chat") return;
    const hasNewMessages = messages.length !== previousMessageCountRef.current;
    if (hasNewMessages && shouldAutoScrollChatRef.current) {
      container.scrollTo({ top: container.scrollHeight, behavior: previousMessageCountRef.current === 0 ? "auto" : "smooth" });
    }
    previousMessageCountRef.current = messages.length;
  }, [messages.length, tab, loading]);

  function handleChatScroll() {
    const container = chatScrollRef.current;
    if (!container) return;
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    shouldAutoScrollChatRef.current = distanceFromBottom < 120;
  }

  async function loadComments(postId: string) {
    setExpandedPost((current) => current === postId ? "" : postId);
    const { data, error: loadError } = await supabase.from("spatdel_community_comments").select("id, post_id, author_id, body, created_at").eq("post_id", postId).order("created_at", { ascending: true });
    if (loadError) { setError("Could not load replies."); return; }
    const rows = (data || []) as Comment[];
    setComments((current) => ({ ...current, [postId]: rows }));
    await loadProfiles(rows.map((c) => c.author_id));
  }

  async function editPost(post: Post) {
    if (post.author_id !== userId || !["admin", "chairman"].includes(currentRole)) return;
    const nextBody = window.prompt("Edit your community post", post.body);
    if (nextBody === null) return;
    const body = nextBody.trim();
    if (!body && !post.image_url) { setError("A post must contain text or a picture."); return; }
    const { error: updateError } = await supabase.from("spatdel_community_posts").update({ body }).eq("id", post.id).eq("author_id", userId);
    if (updateError) { setError("Could not edit your post. Check the latest Community Pulse migration."); return; }
    setNotice("Your post was updated."); await loadPosts();
  }

  async function deletePost(post: Post) {
    if (post.author_id !== userId || !["admin", "chairman"].includes(currentRole)) return;
    if (!window.confirm("Delete your community post? This cannot be undone.")) return;
    const { error: deleteError } = await supabase.from("spatdel_community_posts").delete().eq("id", post.id).eq("author_id", userId);
    if (deleteError) { setError("Could not delete your post. Check the latest Community Pulse migration."); return; }
    setNotice("Your post was deleted."); await loadPosts();
  }

  async function markMessageRead(message: ChatMessage) {
    if (message.author_id === userId || markedReadIds.includes(message.id)) return;
    const { error: readError } = await supabase.from("spatdel_community_message_reads").insert({ message_id: message.id, user_id: userId });
    if (readError && readError.code !== "23505") { setError("Could not mark this message as read."); return; }
    setMarkedReadIds((current) => current.includes(message.id) ? current : [...current, message.id]);
    setMessageReads((current) => ({ ...current, [message.id]: [...(current[message.id] || []), { message_id: message.id, user_id: userId, read_at: new Date().toISOString() }] }));
  }

  async function submitPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    const body = postDraft.trim();
    if ((!body && !postImage) || !userId || sending) return;
    const propertyAdPattern = /\b(for sale|house for sale|home for sale|property for sale|land for sale|selling (?:a |my |the )?(?:house|home|property|land)|buy (?:this )?(?:house|home|property|land)|real estate listing|rent(?:al)? (?:available|available now|house|apartment|flat)|to let|available for rent|bedroom apartment for rent)\b/i;
    if (currentRole === "chairman" && propertyAdPattern.test(body)) {
      setError("Chairmen cannot advertise houses, land, or rentals in Community Pulse. Agents and landlords should use SPATDEL property listings for advertisements.");
      return;
    }
    setSending(true);
    let imageUrl: string | null = null;
    if (postImage) {
      const safeName = postImage.name.toLowerCase().replace(/[^a-z0-9.-]/g, "-");
      const path = `${userId}/${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from("community-post-images").upload(path, postImage, { upsert: false, contentType: postImage.type });
      if (uploadError) { setSending(false); setError("Picture upload failed. Make sure the Community Post SQL migration has been run."); return; }
      imageUrl = supabase.storage.from("community-post-images").getPublicUrl(path).data.publicUrl;
    }
    const { error: insertError } = await supabase.from("spatdel_community_posts").insert({ author_id: userId, body, image_url: imageUrl });
    setSending(false);
    if (insertError) { setError(`Your post could not be published: ${insertError.message}`); return; }
    setPostDraft(""); setPostImage(null); setPostImagePreview("");
    if (imageInputRef.current) imageInputRef.current.value = "";
    setNotice("Your community post is live."); await loadPosts();
  }

  async function submitComment(event: FormEvent<HTMLFormElement>, postId: string) {
    event.preventDefault(); setError(""); setNotice("");
    const body = (commentDrafts[postId] || "").trim();
    if (!body || !userId || sending) return;
    setSending(true);
    const { error: insertError } = await supabase.from("spatdel_community_comments").insert({ post_id: postId, author_id: userId, body });
    setSending(false);
    if (insertError) { setError("Your reply could not be sent."); return; }
    setCommentDrafts((current) => ({ ...current, [postId]: "" }));
    const { data } = await supabase.from("spatdel_community_comments").select("id, post_id, author_id, body, created_at").eq("post_id", postId).order("created_at", { ascending: true });
    const rows = (data || []) as Comment[];
    setComments((current) => ({ ...current, [postId]: rows }));
    await loadProfiles(rows.map((c) => c.author_id));
  }

  async function submitChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const body = chatDraft.trim();
    if (!body || !userId || sending) return;
    setSending(true);
    const { error: insertError } = await supabase.from("spatdel_community_messages").insert({ author_id: userId, body, reply_to_id: replyTo?.id || null });
    setSending(false);
    if (insertError) { setError("Message could not be sent. Please try again."); return; }
    setChatDraft(""); setReplyTo(null); await loadMessages();
  }

  async function saveEditedMessage(message: ChatMessage) {
    const body = editingMessageDraft.trim();
    if (message.author_id !== userId || message.property_type || !body || body.length > 1000) return;
    const { error: updateError } = await supabase.from("spatdel_community_messages").update({ body }).eq("id", message.id).eq("author_id", userId);
    if (updateError) { setError("Could not edit this message. Check your Community chat permissions in Supabase."); return; }
    setEditingMessageId("");
    setEditingMessageDraft("");
    setNotice("Your message was updated.");
    await loadMessages();
  }

  async function deleteChatMessage(message: ChatMessage) {
    if (message.author_id !== userId) return;
    if (!window.confirm("Delete your message for everyone? This cannot be undone.")) return;
    const { error: deleteError } = await supabase.from("spatdel_community_messages").delete().eq("id", message.id).eq("author_id", userId);
    if (deleteError) { setError("Could not delete this message. Check your Community chat permissions in Supabase."); return; }
    if (replyTo?.id === message.id) setReplyTo(null);
    setNotice("Your message was deleted.");
    await loadMessages();
  }

  async function submitPropertyInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    if (currentRole !== "tenant") { setError("Only tenant accounts can upload a property inquiry here."); return; }
    if (!userId || !propertyImage || !propertyLocation.trim() || !propertyQuestion.trim() || sending) { setError("Add a property picture, location, and your question so members can help."); return; }
    setSending(true);
    const safeName = propertyImage.name.toLowerCase().replace(/[^a-z0-9.-]/g, "-");
    const path = `${userId}/${Date.now()}-${safeName}`;
    const { error: uploadError } = await supabase.storage.from("community-property-inquiries").upload(path, propertyImage, { upsert: false, contentType: propertyImage.type });
    if (uploadError) { setSending(false); setError("Property picture upload failed. Make sure the property inquiry migration has been run in Supabase."); return; }
    const imageUrl = supabase.storage.from("community-property-inquiries").getPublicUrl(path).data.publicUrl;
    const summary = `Property question: ${propertyType}. Location: ${propertyLocation.trim()}. ${propertyBudget.trim() ? `Budget: ${propertyBudget.trim()}. ` : ""}${propertyQuestion.trim()}`;
    const { error: insertError } = await supabase.from("spatdel_community_messages").insert({ author_id: userId, body: summary, property_image_url: imageUrl, property_type: propertyType, property_location: propertyLocation.trim(), property_budget: propertyBudget.trim() || null, property_question: propertyQuestion.trim() });
    setSending(false);
    if (insertError) { setError(`Property question could not be posted: ${insertError.message}`); return; }
    setPropertyImage(null); setPropertyPreview(""); setPropertyLocation(""); setPropertyBudget(""); setPropertyQuestion("");
    setShowPropertyInquiry(false); if (propertyInputRef.current) propertyInputRef.current.value = "";
    setNotice("Your property question is in the live community chat."); await loadMessages();
  }

  async function reportContent(targetType: "post" | "comment" | "message", targetId: string) {
    const reason = window.prompt("Why are you reporting this content? (At least 3 characters)");
    if (!reason?.trim()) return;
    const { error: reportError } = await supabase.from("spatdel_community_reports").insert({ reporter_id: userId, target_type: targetType, target_id: targetId, reason: reason.trim().slice(0, 500) });
    if (reportError) setError(reportError.code === "23505" ? "You have already reported this content." : "Could not submit the report.");
    else setNotice("Report sent to the SPATDEL moderation team.");
  }

  function displayName(id: string) {
    const p = profiles[id];
    return p?.username ? "@" + p.username : (p?.full_name || "SPATDEL member");
  }

  function roleLabel(id: string) {
    const role = profiles[id]?.role;
    return role ? role.charAt(0).toUpperCase() + role.slice(1) : "Member";
  }

  function communityLabel(id: string) {
    return profiles[id]?.community_label || "";
  }

  function memberLink(id: string) {
    router.push("/profile/" + id + "?returnTo=" + encodeURIComponent("/community"));
  }

  function timeLabel(value: string) {
    return new Date(value).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
  }

  return (
    <main className="min-h-screen bg-[#f8f7f2] text-[#102f46]">
      <header className="sticky top-0 z-20 border-b border-[#102f46]/10 bg-[#f8f7f2]/95 backdrop-blur">
        <div className="spatdel-page-container spatdel-page-container--narrow flex items-center justify-between py-3 sm:px-6">
          <button onClick={() => router.push("/")} className="flex items-center gap-2 text-sm font-bold hover:text-[#087b62]"><ArrowLeft size={18} /> Back to SPATDEL</button>
          <img src="/spatdel.png" alt="SPATDEL" className="h-10 w-auto object-contain" />
        </div>
      </header>

      <div className="spatdel-page-container spatdel-page-container--narrow py-8 sm:px-6 sm:py-12">
        <div className="rounded-2xl bg-[#102f46] p-6 text-white sm:p-9">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-[#19e58f]"><Users size={14} /> COMMUNITY PULSE</span>
          <h1 className="mt-4 text-3xl font-black sm:text-4xl">Your neighbourhood. Your voice.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/70">Share local updates, ask housing questions, and connect with tenants, agents, and landlords. Keep personal contact details private and treat members respectfully.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button onClick={() => setTab("posts")} className={`rounded-lg px-4 py-3 text-sm font-bold ${tab === "posts" ? "bg-[#19e58f] text-[#071b18]" : "bg-white/10 text-white"}`}><MessagesSquare className="mr-2 inline" size={17} /> Community posts</button>
            <button onClick={() => setTab("chat")} className={`rounded-lg px-4 py-3 text-sm font-bold ${tab === "chat" ? "bg-[#19e58f] text-[#071b18]" : "bg-white/10 text-white"}`}><MessageCircle className="mr-2 inline" size={17} /> Live community chat</button>
            <button onClick={() => router.push("/community/activities")} className="rounded-lg bg-white/10 px-4 py-3 text-sm font-bold text-white hover:bg-white/20"><CalendarDays className="mr-2 inline" size={17} /> Events & polls</button>
          </div>
        </div>

        {notice && <p role="status" className="mt-4 rounded-lg border border-[#087b62]/20 bg-[#e4f5ee] px-4 py-3 text-sm font-semibold text-[#087b62]">{notice}</p>}
        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}

        {loading ? <div className="mt-8 flex items-center justify-center gap-3 rounded-xl bg-white p-12"><LoaderCircle className="animate-spin" /> Loading Community Pulse...</div> : tab === "posts" ? (
          <div className="mt-6 grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
            {["admin", "chairman"].includes(currentRole) && <form onSubmit={submitPost} className="h-fit rounded-2xl border border-[#102f46]/10 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-black">Start a conversation</h2>
              <p className="mt-1 text-xs leading-5 text-[#71808a]">Ask a question, share a local update, or give housing advice.</p>
              <textarea value={postDraft} onChange={(e) => setPostDraft(e.target.value.slice(0, 3000))} maxLength={3000} rows={4} placeholder="Add a caption or community update..." className="mt-4 w-full resize-y rounded-xl border border-[#102f46]/15 bg-[#f8f7f2] p-3 text-sm outline-none focus:border-[#087b62]" />
              <div className="mt-2 flex items-center justify-between text-[11px] text-[#71808a]"><span>{currentRole === "chairman" ? "Community updates only. Property adverts are blocked." : "Only admins and chairmen can publish community updates."}</span><span>{postDraft.length}/3000 · caption required</span></div>
              <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; if (!file.type.startsWith("image/")) { setError("Choose an image file."); return; } if (file.size > 5 * 1024 * 1024) { setError("Choose an image under 5 MB."); e.target.value = ""; return; } setPostImage(file); setPostImagePreview(URL.createObjectURL(file)); setError(""); }} />
              <button type="button" onClick={() => imageInputRef.current?.click()} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#102f46]/15 px-3 py-2 text-sm font-bold hover:border-[#087b62]"><ImagePlus size={17} /> {postImage ? "Change picture" : "Add picture"}</button>
              {postImagePreview && <div className="mt-3 overflow-hidden rounded-xl border border-[#102f46]/10"><div className="flex items-center justify-between bg-[#f8f7f2] px-3 py-2 text-xs font-bold"><span>Picture preview</span><button type="button" onClick={() => { setPostImage(null); setPostImagePreview(""); if (imageInputRef.current) imageInputRef.current.value = ""; }} aria-label="Remove selected picture" className="rounded p-1 hover:bg-white"><X size={15} /></button></div><img src={postImagePreview} alt="Preview of community post" className="max-h-64 w-full object-contain bg-black/5" /><p className="px-3 py-2 text-xs text-[#71808a]">Your caption above will appear with this picture.</p></div>}
              <div className="mt-4 flex gap-2"><button type="button" onClick={() => { setEditingPostId(""); setPostDraft(""); setPostImage(null); setPostImagePreview(""); }} className="rounded-lg border px-3 py-3 text-sm font-bold">Clear</button><button disabled={!postDraft.trim() || sending} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#087b62] px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><Send size={16} /> {sending ? "Saving..." : editingPostId ? "Save changes" : "Publish post"}</button></div>
            </form>}
            <section className={["admin", "chairman"].includes(currentRole) ? "" : "lg:col-span-2"}>
              <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-black">Community discussions</h2><span className="text-xs text-[#71808a]">{posts.length} recent posts</span></div>
              {posts.length === 0 ? <div className="rounded-xl border border-dashed border-[#102f46]/20 bg-white p-8 text-center"><MessagesSquare className="mx-auto text-[#087b62]" size={28} /><p className="mt-3 font-bold">Be the first to start a discussion.</p><p className="mt-1 text-sm text-[#71808a]">Your post will appear here for other members.</p></div> : <div className="space-y-4">{posts.map((post) => <article key={post.id} className="rounded-2xl border border-[#102f46]/10 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3"><button onClick={() => memberLink(post.author_id)} className="flex items-center gap-3 text-left"><span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#e4f5ee] text-sm font-black text-[#087b62]">{profiles[post.author_id]?.avatar_url ? <img src={profiles[post.author_id].avatar_url!} alt="" className="h-full w-full object-cover" /> : displayName(post.author_id).slice(0,1).toUpperCase()}</span><span><b className="block text-sm">{displayName(post.author_id)}</b><span className="text-xs text-[#71808a]">{roleLabel(post.author_id)} · {timeLabel(post.created_at)}</span>{communityLabel(post.author_id) && <span className="mt-1 block text-[11px] font-semibold text-[#087b62]">Community: {communityLabel(post.author_id)}</span>}</span></button><div className="flex items-center gap-1">{post.author_id === userId && ["admin", "chairman"].includes(currentRole) && <><button title="Edit your post" onClick={() => { setEditingPostId(post.id); setPostDraft(post.body); setPostImage(null); setPostImagePreview(""); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="rounded-lg px-2 py-2 text-xs font-bold text-[#087b62] hover:bg-[#e4f5ee]">Edit</button><button title="Delete your post" onClick={() => void deletePost(post)} className="rounded-lg px-2 py-2 text-xs font-bold text-red-600 hover:bg-red-50">Delete</button></>}<button title="Report post" onClick={() => void reportContent("post", post.id)} className="rounded-lg p-2 text-[#71808a] hover:bg-red-50 hover:text-red-600"><ShieldAlert size={17} /></button></div></div>
                {post.body && <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6">{post.body}</p>}
                {post.image_url && <div className="mt-4 overflow-hidden rounded-xl border border-[#102f46]/10 bg-[#f8f7f2]"><img src={post.image_url} alt={post.body || "Community post picture"} className="max-h-[520px] w-full object-contain" /></div>}
                <div className="mt-4 border-t border-[#102f46]/10 pt-3"><button onClick={() => void loadComments(post.id)} className="inline-flex items-center gap-2 text-sm font-bold text-[#087b62]"><MessageCircle size={16} /> {expandedPost === post.id ? "Hide replies" : "View / reply to comments"} <span className="text-xs font-normal text-[#71808a]">{comments[post.id]?.length ? `(${comments[post.id].length})` : ""}</span></button></div>
                {expandedPost === post.id && <div className="mt-4 space-y-3">{(comments[post.id] || []).map((comment) => <div key={comment.id} className="rounded-lg bg-[#f8f7f2] p-3"><div className="flex items-start justify-between gap-2"><button onClick={() => memberLink(comment.author_id)} className="flex items-center gap-2 text-left text-xs font-black hover:text-[#087b62]"><span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-white text-[#087b62]">{profiles[comment.author_id]?.avatar_url ? <img src={profiles[comment.author_id].avatar_url!} alt="" className="h-full w-full object-cover" /> : displayName(comment.author_id).replace(/^@/, "").slice(0,1).toUpperCase()}</span><span>{displayName(comment.author_id)}<span className="mt-0.5 block text-[10px] font-normal text-[#71808a]">{roleLabel(comment.author_id)} · View profile</span></span></button><button title="Report comment" onClick={() => void reportContent("comment", comment.id)} className="text-[#71808a] hover:text-red-600"><ShieldAlert size={14} /></button></div><p className="mt-1 whitespace-pre-wrap break-words text-sm">{comment.body}</p><p className="mt-2 text-[10px] text-[#71808a]">{timeLabel(comment.created_at)}</p></div>)}
                  <form onSubmit={(e) => void submitComment(e, post.id)} className="space-y-2"><div className="flex gap-2"><input value={commentDrafts[post.id] || ""} onChange={(e) => setCommentDrafts((current) => ({ ...current, [post.id]: e.target.value.slice(0, 1500) }))} maxLength={1500} placeholder="Write a helpful reply..." className="min-w-0 flex-1 rounded-lg border border-[#102f46]/15 px-3 py-2 text-sm outline-none focus:border-[#087b62]" /><button type="button" onClick={() => setEmojiPickerPost((current) => current === post.id ? "" : post.id)} aria-label="Add emoji" className="rounded-lg border px-3 text-[#087b62]"><Smile size={18} /></button><button disabled={!(commentDrafts[post.id] || "").trim() || sending} className="rounded-lg bg-[#087b62] px-3 text-white disabled:opacity-50"><Send size={16} /></button></div>{emojiPickerPost === post.id && <div className="flex flex-wrap gap-1 rounded-lg bg-white p-2">{["😀","😂","🥰","👍","❤️","🙏","🎉","👏","😮","😢","🔥","🏡"].map((emoji) => <button type="button" key={emoji} onClick={() => setCommentDrafts((current) => ({ ...current, [post.id]: ((current[post.id] || "") + emoji).slice(0,1500) }))} className="rounded-md p-1 text-xl hover:bg-[#e4f5ee]" aria-label={`Add ${emoji}`}>{emoji}</button>)}</div>}</form>
                </div>}
              </article>)}</div>}
            </section>
          </div>
        ) : (
          <section className="mt-6 overflow-hidden rounded-2xl border border-[#102f46]/10 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-[#102f46]/10 bg-[#e4f5ee] px-5 py-4"><div><h2 className="font-black">SPATDEL Live Room</h2><p className="mt-1 text-xs text-[#71808a]">All signed-in SPATDEL users can join. Messages refresh automatically every 5 seconds.</p></div><span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#087b62]"><span className="h-2 w-2 rounded-full bg-[#087b62]" /> All members</span></div>
            <div ref={chatScrollRef} onScroll={handleChatScroll} className="flex h-[55vh] min-h-[340px] flex-col gap-3 overflow-y-auto bg-[#f8f7f2] p-4 sm:p-6">
              {messages.length === 0 ? <p className="m-auto text-center text-sm text-[#71808a]">No messages yet. Start the conversation 👋</p> : messages.map((message) => <div key={message.id} className={`max-w-[85%] rounded-2xl p-3 shadow-sm sm:max-w-[70%] ${message.author_id === userId ? "ml-auto bg-[#087b62] text-white" : "mr-auto bg-white text-[#102f46]"}`}>
                <button onClick={() => memberLink(message.author_id)} className="mb-2 flex items-center gap-2 text-left"><span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#e4f5ee] text-xs font-black text-[#087b62]">{profiles[message.author_id]?.avatar_url ? <img src={profiles[message.author_id].avatar_url!} alt="" className="h-full w-full object-cover" /> : displayName(message.author_id).replace(/^@/, "").slice(0, 1).toUpperCase()}</span><span><b className={`block text-xs ${message.author_id === userId ? "text-[#c9ffe8]" : "text-[#087b62]"}`}>{message.author_id === userId ? "You" : displayName(message.author_id)}</b><span className="block text-[10px] opacity-70">{roleLabel(message.author_id)} · View profile</span></span></button>
                {communityLabel(message.author_id) && <p className="mb-1 text-[10px] font-semibold opacity-75">Community: {communityLabel(message.author_id)}</p>}
                {message.reply_to_id && <p className="mb-2 rounded-lg bg-black/5 px-2 py-1 text-[10px] opacity-80">↳ Replying to {displayName(messages.find((item) => item.id === message.reply_to_id)?.author_id || "")}: {messages.find((item) => item.id === message.reply_to_id)?.body?.slice(0, 100) || "earlier message"}</p>}
                {message.property_image_url && <div className="mb-2 overflow-hidden rounded-xl border border-black/10"><img src={message.property_image_url} alt="Property shared for advice" className="max-h-64 w-full object-contain bg-black/5" /></div>}{message.property_type ? <div className="mb-2 rounded-lg bg-black/5 p-2 text-xs"><b>Property inquiry</b><p className="mt-1">Type: {message.property_type}</p>{message.property_location && <p>Location: {message.property_location}</p>}{message.property_budget && <p>Budget: {message.property_budget}</p>}{message.property_question && <p className="mt-1">Question: {message.property_question}</p>}</div> : editingMessageId === message.id ? <div className="mb-2 space-y-2"><textarea value={editingMessageDraft} onChange={(e) => setEditingMessageDraft(e.target.value.slice(0, 1000))} maxLength={1000} rows={3} className="w-full rounded-lg border border-[#102f46]/20 bg-white p-2 text-sm text-[#102f46] outline-none focus:border-[#087b62]" /><div className="flex gap-2"><button type="button" onClick={() => void saveEditedMessage(message)} disabled={!editingMessageDraft.trim()} className="rounded-lg bg-[#19e58f] px-3 py-1.5 text-xs font-bold text-[#102f46] disabled:opacity-50">Save edit</button><button type="button" onClick={() => { setEditingMessageId(""); setEditingMessageDraft(""); }} className="rounded-lg bg-black/5 px-3 py-1.5 text-xs font-bold">Cancel</button></div></div> : <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] opacity-75"><span className="inline-flex items-center gap-1"><Clock3 size={11} />{timeLabel(message.created_at)}{message.reply_to_id && <span className="ml-1 rounded-full bg-black/5 px-2 py-0.5">in reply thread</span>}{message.author_id === userId && <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-black/5 px-2 py-0.5">{(messageReads[message.id] || []).some((read) => read.user_id !== userId) ? <><CheckCheck size={12} /> Read</> : <><Check size={12} /> Sent</>}</span>}</span><span className="flex items-center gap-3"><button onClick={() => { setReplyTo(message); if (message.property_type) setChatDraft(`Regarding ${message.property_type} in ${message.property_location || "the shared location"}: `); }} title={message.property_type ? "Ask a follow-up about this property" : "Reply to message"} className="inline-flex items-center gap-1 font-bold"><MessageCircle size={13} /> {message.property_type ? "Ask about property" : "Reply"}</button>{message.author_id !== userId && !markedReadIds.includes(message.id) && !(messageReads[message.id] || []).some((read) => read.user_id === userId) && <button onClick={() => void markMessageRead(message)} className="inline-flex items-center gap-1 rounded-full bg-[#e4f5ee] px-2 py-1 font-bold text-[#087b62]"><Check size={12} /> Mark read</button>}{message.author_id === userId && !message.property_type && <><button onClick={() => { setEditingMessageId(message.id); setEditingMessageDraft(message.body); }} title="Edit your message" className="font-bold">Edit</button><button onClick={() => void deleteChatMessage(message)} title="Delete your message" className="font-bold text-red-600">Delete</button></>} <button onClick={() => void reportContent("message", message.id)} title="Report message"><ShieldAlert size={13} /></button></span></div>
              </div>)}
            </div>
            {replyTo && <div className="flex items-center justify-between gap-3 border-t border-[#102f46]/10 bg-[#e4f5ee] px-4 py-2 text-xs"><span className="min-w-0"><b className="block">{replyTo.property_type ? `Property discussion · ${replyTo.property_type}` : `Replying to ${displayName(replyTo.author_id)}`}</b><span className="block truncate">{replyTo.property_type ? `${replyTo.property_location || "Location not provided"} · ${replyTo.property_question || replyTo.body}` : replyTo.body.slice(0, 90)}</span></span><button type="button" onClick={() => { setReplyTo(null); setChatDraft(""); }} aria-label="Cancel reply"><X size={16} /></button></div>}
            <>{currentRole === "tenant" && <div className="border-t border-[#102f46]/10 px-3 pt-3 sm:px-4"><button type="button" onClick={() => setShowPropertyInquiry((value) => !value)} className="inline-flex items-center gap-2 rounded-lg border border-[#087b62]/30 px-3 py-2 text-sm font-bold text-[#087b62]"><ImagePlus size={17} /> {showPropertyInquiry ? "Close property question" : "Upload a property to ask about it"}</button>{showPropertyInquiry && <form onSubmit={submitPropertyInquiry} className="mt-3 grid gap-3 rounded-xl border border-[#102f46]/10 bg-[#f8f7f2] p-4 sm:grid-cols-2"><div className="sm:col-span-2"><p className="font-black">Ask the community about a property</p><p className="mt-1 text-xs text-[#71808a]">Tenant accounts only. This is a question, not a property listing.</p></div><label className="text-xs font-bold">Property photo<input ref={propertyInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full text-sm" onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; if (!["image/jpeg","image/png","image/webp"].includes(file.type)) { setError("Choose a JPG, PNG, or WebP image."); e.target.value = ""; return; } if (file.size > 5 * 1024 * 1024) { setError("Choose an image under 5 MB."); e.target.value = ""; return; } setPropertyImage(file); setPropertyPreview(URL.createObjectURL(file)); setError(""); }} /></label><label className="text-xs font-bold">Property type<select value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className="mt-1 w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2 text-sm"><option>Apartment</option><option>House</option><option>Room</option><option>Land</option><option>Commercial</option><option>Other</option></select></label>{propertyPreview && <img src={propertyPreview} alt="Property inquiry preview" className="max-h-48 w-full rounded-lg bg-white object-contain sm:col-span-2" />}<label className="text-xs font-bold">Area / location<input required value={propertyLocation} onChange={(e) => setPropertyLocation(e.target.value.slice(0, 180))} maxLength={180} placeholder="Town, city, region, country" className="mt-1 w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2 text-sm" /></label><label className="text-xs font-bold">Budget (optional)<input value={propertyBudget} onChange={(e) => setPropertyBudget(e.target.value.slice(0, 100))} maxLength={100} placeholder="Currency and amount" className="mt-1 w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2 text-sm" /></label><label className="text-xs font-bold sm:col-span-2">What do you want to know?<textarea required value={propertyQuestion} onChange={(e) => setPropertyQuestion(e.target.value.slice(0, 800))} maxLength={800} rows={3} placeholder="Ask about price, safety, transport, condition, or the area..." className="mt-1 w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2 text-sm" /></label><button disabled={sending || !propertyImage || !propertyLocation.trim() || !propertyQuestion.trim()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#087b62] px-4 py-3 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2"><Send size={16} /> {sending ? "Uploading..." : "Post property question"}</button></form>}</div>}<form onSubmit={submitChat} className="flex gap-2 border-t border-[#102f46]/10 p-3 sm:p-4"><input value={chatDraft} onChange={(e) => setChatDraft(e.target.value.slice(0, 1000))} maxLength={1000} placeholder={replyTo?.property_type ? "Ask a follow-up about this property..." : replyTo ? "Write your reply..." : "Send a message to the community..."} className="min-w-0 flex-1 rounded-xl border border-[#102f46]/15 px-4 py-3 text-sm outline-none focus:border-[#087b62]" /><button disabled={!chatDraft.trim() || sending} aria-label="Send community message" className="flex items-center justify-center rounded-xl bg-[#087b62] px-5 text-white disabled:opacity-50"><Send size={18} /></button></form></>
          </section>
        )}
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#102f46]/10 bg-white p-4 text-xs leading-5 text-[#71808a]"><ShieldAlert className="mt-0.5 shrink-0 text-[#087b62]" size={18} /><p>Keep your exact home address, passwords, bank details, and private contact information out of public discussions. Report abusive or suspicious content. Reports are stored for moderation; an admin review dashboard still needs to be connected.</p></div>
      </div>
    </main>
  );
}
