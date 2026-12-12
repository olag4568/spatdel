"use client";

import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, LoaderCircle, Save, UserRound, Menu, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type MemberProfile = {
  id: string;
  full_name: string | null;
  username: string | null;
  bio: string | null;
  avatar_url: string | null;
  contact_phone: string | null;
  location: string | null;
  role: string;
};

export default function EditProfilePage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [userId, setUserId] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [location, setLocation] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: auth } = await supabase.auth.getUser();
      if (!active) return;
      if (!auth.user) {
        router.replace("/login");
        return;
      }
      setUserId(auth.user.id);
      const { data, error: profileError } = await supabase.rpc("spatdel_get_my_profile");
      if (!active) return;
      if (profileError) {
        setError("Could not load your profile. Run the latest member profile migration in Supabase first.");
      } else {
        const profile = ((data ?? [])[0] ?? null) as MemberProfile | null;
        if (profile) {
          setFullName(profile.full_name ?? "");
          setUsername(profile.username ?? "");
          setBio(profile.bio ?? "");
          setContactPhone(profile.contact_phone ?? "");
          setLocation(profile.location ?? "");
          setAvatarUrl(profile.avatar_url ?? "");
        } else {
          setError("Your SPATDEL profile could not be found.");
        }
      }
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [router, supabase]);

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    setError("");
    setNotice("");
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPG, PNG, or WebP image.");
      event.target.value = "";
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError("Your photo must be 3 MB or smaller.");
      event.target.value = "";
      return;
    }
    setSelectedPhoto(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const cleanName = fullName.trim();
    const cleanUsername = username.trim().toLowerCase().replace(/^@/, "");
    if (cleanName.length < 2 || cleanName.length > 80) {
      setError("Your display name must be between 2 and 80 characters.");
      return;
    }
    if (!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(cleanUsername)) {
      setError("Username must be 3–24 characters using letters, numbers, underscores, or hyphens.");
      return;
    }
    if (bio.trim().length > 280) {
      setError("Your bio must be 280 characters or fewer.");
      return;
    }
    if (contactPhone.trim().length > 30 || location.trim().length > 120) {
      setError("Contact number must be 30 characters or fewer and location 120 characters or fewer.");
      return;
    }

    setSaving(true);
    let finalAvatarUrl = avatarUrl;

    try {
      if (selectedPhoto) {
        setUploading(true);
        const extension = selectedPhoto.type === "image/png" ? "png" : selectedPhoto.type === "image/webp" ? "webp" : "jpg";
        const filePath = `${userId}/avatar-${Date.now()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from("profile-photos")
          .upload(filePath, selectedPhoto, { upsert: true, contentType: selectedPhoto.type });
        setUploading(false);
        if (uploadError) throw new Error(uploadError.message);
        finalAvatarUrl = supabase.storage.from("profile-photos").getPublicUrl(filePath).data.publicUrl;
      }

      const { data, error: saveError } = await supabase.rpc("spatdel_update_my_profile", {
        p_full_name: cleanName,
        p_username: cleanUsername,
        p_bio: bio.trim() || null,
        p_avatar_url: finalAvatarUrl || null,
        p_contact_phone: contactPhone.trim() || null,
        p_location: location.trim() || null,
      });
      if (saveError) throw new Error(saveError.message);
      const saved = ((data ?? [])[0] ?? null) as MemberProfile | null;
      if (saved) {
        setFullName(saved.full_name ?? cleanName);
        setUsername(saved.username ?? cleanUsername);
        setBio(saved.bio ?? "");
        setContactPhone(saved.contact_phone ?? contactPhone.trim());
        setLocation(saved.location ?? location.trim());
        setAvatarUrl(saved.avatar_url ?? "");
        setSelectedPhoto(null);
        setPhotoPreview("");
      }
      setNotice("Your SPATDEL profile has been updated.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save your profile.");
    } finally {
      setSaving(false);
      setUploading(false);
    }
  }

  const shownPhoto = photoPreview || avatarUrl;

  if (loading) {
    return <main className="flex min-h-screen items-center justify-center bg-[#f8f7f2] text-[#102f46]"><LoaderCircle className="animate-spin" size={30} /></main>;
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#e4f2ec_0%,_#f7f8f5_42%,_#f4f6f7_100%)] text-[#102f46]">
      <header className="sticky top-0 z-30 border-b border-[#102f46]/10 bg-[#fbfcfa]/95 backdrop-blur-xl">
        <div className="spatdel-page-container flex items-center justify-between py-3 sm:px-7">
          <button onClick={() => router.push("/")} aria-label="SPATDEL home" className="flex shrink-0 items-center"><img src="/spatdel.png" alt="SPATDEL" className="h-12 w-auto object-contain sm:h-14" /></button>
          <nav className="hidden items-center gap-8 lg:flex">
            <button onClick={() => router.push("/")} className="text-sm font-semibold text-[#52636b] transition hover:text-[#087b62]">Find homes</button>
            <button onClick={() => router.push("/community")} className="text-sm font-semibold text-[#52636b] transition hover:text-[#087b62]">Community</button>
            <button onClick={() => router.push("/messages")} className="text-sm font-semibold text-[#52636b] transition hover:text-[#087b62]">Messages</button>
          </nav>
          <div className="hidden items-center gap-3 lg:flex">
            <span className="rounded-full bg-[#edf5f0] px-4 py-2 text-xs font-extrabold tracking-wide text-[#087b62]">PROFILE SETTINGS</span>
            <button onClick={() => router.back()} className="rounded-full bg-[#102f46] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#174763]"><ArrowLeft className="mr-1 inline" size={15} /> Back to profile</button>
          </div>
          <button onClick={() => setMobileNavOpen(v => !v)} aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileNavOpen} className="rounded-xl border border-[#dce5df] p-2.5 text-[#102f46] lg:hidden">{mobileNavOpen ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
        {mobileNavOpen && <div className="border-t border-[#102f46]/10 bg-[#fbfcfa] px-4 py-4 lg:hidden"><div className="mx-auto grid max-w-[1280px] gap-1">
          <button onClick={() => router.push("/")} className="rounded-xl px-4 py-3 text-left text-sm font-semibold hover:bg-white">Find homes</button>
          <button onClick={() => router.push("/community")} className="rounded-xl px-4 py-3 text-left text-sm font-semibold hover:bg-white">Community</button>
          <button onClick={() => router.push("/messages")} className="rounded-xl px-4 py-3 text-left text-sm font-semibold hover:bg-white">Messages</button>
          <button onClick={() => router.back()} className="rounded-xl px-4 py-3 text-left text-sm font-semibold text-[#087b62] hover:bg-white">Back to profile</button>
        </div></div>}
      </header>

      <section className="spatdel-page-container spatdel-page-container--narrow py-7 sm:px-7 sm:py-10">
        <div className="overflow-hidden rounded-[2rem] border border-white bg-white shadow-[0_24px_80px_-35px_rgba(16,47,70,0.28)]">
          <div className="bg-[linear-gradient(115deg,#073f36_0%,#087b62_58%,#8abca4_100%)] px-6 py-8 text-white sm:px-9 sm:py-10"><span className="text-xs font-extrabold tracking-[0.2em] text-white/70">YOUR SPATDEL IDENTITY</span><h1 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">Make your profile yours</h1><p className="mt-2 max-w-xl text-sm leading-6 text-white/80">A clear introduction helps the SPATDEL community recognise and connect with you.</p></div>
          <div className="p-5 sm:p-9">
          {error && <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          {notice && <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

          <form onSubmit={handleSave} className="mt-7 grid gap-6 md:grid-cols-2">
            <div className="flex flex-col items-center gap-3 rounded-3xl border border-[#e5eee8] bg-[#f5f9f6] p-6 md:col-span-2 md:flex-row md:justify-between md:px-8">
              {shownPhoto ? <img src={shownPhoto} alt="Profile preview" className="h-28 w-28 rounded-full border-4 border-white object-cover shadow-lg" /> : <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-white bg-[#e8f0f4] text-[#102f46] shadow-sm"><UserRound size={52} /></div>}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#d5dde2] bg-white px-4 py-2.5 text-sm font-bold hover:bg-[#f5f7f8]">
                <Camera size={17} /> Choose photo
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoChange} className="sr-only" />
              </label>
              <p className="text-xs text-[#687987]">JPG, PNG, or WebP · max 3 MB</p>
            </div>

            <div>
              <label htmlFor="fullName" className="mb-2 block text-sm font-bold">Display name</label>
              <input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={80} required className="w-full rounded-2xl border border-[#dce5df] bg-white px-4 py-3.5 text-sm outline-none transition placeholder:text-[#a0aaa5] focus:border-[#087b62] focus:ring-4 focus:ring-[#087b62]/10" placeholder="Your name" />
            </div>
            <div>
              <label htmlFor="username" className="mb-2 block text-sm font-bold">Username</label>
              <div className="flex items-center rounded-2xl border border-[#dce5df] px-4 transition focus-within:border-[#087b62] focus-within:ring-4 focus-within:ring-[#087b62]/10"><span className="text-sm text-[#687987]">@</span><input id="username" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))} maxLength={24} minLength={3} required className="w-full border-0 px-2 py-3 text-sm outline-none" placeholder="yourname" /></div>
              <p className="mt-1.5 text-xs text-[#687987]">3–24 characters. Letters, numbers, underscores, and hyphens. Must be unique.</p>
            </div>
            <div>
              <label htmlFor="contactPhone" className="mb-2 block text-sm font-bold">Contact phone number <span className="font-normal text-[#687987]">(optional)</span></label>
              <input id="contactPhone" type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} maxLength={30} className="w-full rounded-xl border border-[#d5dde2] px-4 py-3 text-sm outline-none focus:border-[#087b62]" placeholder="+234 800 000 0000" />
              <p className="mt-1.5 text-xs text-[#687987]">This number will be visible on your profile to signed-in SPATDEL members.</p>
            </div>
            <div>
              <label htmlFor="location" className="mb-2 block text-sm font-bold">Location <span className="font-normal text-[#687987]">(optional)</span></label>
              <input id="location" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={120} className="w-full rounded-xl border border-[#d5dde2] px-4 py-3 text-sm outline-none focus:border-[#087b62]" placeholder="e.g. Yaba, Lagos" />
              <p className="mt-1.5 text-xs text-[#687987]">Use your area or city, not your exact home address.</p>
            </div>
            <div className="md:col-span-2">
              <div className="mb-2 flex items-center justify-between"><label htmlFor="bio" className="text-sm font-bold">Bio</label><span className="text-xs text-[#687987]">{bio.length}/280</span></div>
              <textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} rows={4} className="w-full resize-y rounded-2xl border border-[#dce5df] bg-white px-4 py-3.5 text-sm leading-6 outline-none transition placeholder:text-[#a0aaa5] focus:border-[#087b62] focus:ring-4 focus:ring-[#087b62]/10" placeholder="Tell the SPATDEL community a little about yourself..." />
            </div>
            <button type="submit" disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#087b62] px-5 py-4 text-sm font-extrabold text-white shadow-lg shadow-[#087b62]/20 transition hover:-translate-y-0.5 hover:bg-[#066b55] disabled:cursor-not-allowed disabled:opacity-60 md:col-span-2">
              {saving ? <LoaderCircle className="animate-spin" size={18} /> : <Save size={18} />}
              {uploading ? "Uploading photo..." : saving ? "Saving profile..." : "Save profile"}
            </button>
          </form>
          </div>
        </div>
      </section>
    </main>
  );
}
