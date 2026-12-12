"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CircleUserRound,
  LoaderCircle,
  MapPin,
  MessageCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Role = "tenant" | "agent" | "landlord" | "admin" | string;
type Profile = { id: string; full_name: string | null; username: string | null; bio: string | null; avatar_url: string | null; contact_phone: string | null; location: string | null; role: Role };
type Property = {
  id: string;
  title: string | null;
  price: string | null;
  location: string | null;
  image: string | null;
  listing_purpose: "rent" | "sale" | null;
  beds: number | null;
  baths: number | null;
};

function PublicProfileContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [currentUserId, setCurrentUserId] = useState("");
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function goBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    const requested = typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("returnTo")
      : null;
    const safePath = requested && requested.startsWith("/") && !requested.startsWith("//")
      ? requested
      : "/";
    router.push(safePath);
  }

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      const { data: authData } = await supabase.auth.getUser();
      if (!active) return;
      if (!authData.user) {
        router.replace("/login");
        return;
      }
      setCurrentUserId(authData.user.id);

      const profileId = params.id;
      if (!profileId) {
        setError("This profile link is not valid.");
        setLoading(false);
        return;
      }

      const { data: profileRows, error: profileError } = await supabase.rpc(
        "spatdel_get_public_profile",
        { target_profile_id: profileId }
      );

      if (!active) return;

      if (profileError) {
        setError("Could not load this profile. Make sure the latest SPATDEL profile migration has been run in Supabase.");
        setLoading(false);
        return;
      }

      const profileData = (profileRows ?? [])[0] as Profile | undefined;
      if (!profileData) {
        setError("This SPATDEL profile could not be found.");
        setLoading(false);
        return;
      }

      setProfile(profileData);

      if (profileData.role === "agent" || profileData.role === "landlord") {
        const { data: listings, error: listingError } = await supabase.rpc(
          "spatdel_get_public_profile_properties",
          { target_profile_id: profileId }
        );

        if (!active) return;
        if (listingError) {
          setError("Profile loaded, but approved property listings could not be loaded.");
        } else {
          setProperties((listings ?? []) as Property[]);
        }
      }

      setLoading(false);
    }

    loadProfile();
    return () => {
      active = false;
    };
  }, [params.id, router, supabase]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f8f7f2] text-[#102f46]">
        <LoaderCircle className="animate-spin" size={30} />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#e4f2ec_0%,_#f7f8f5_42%,_#f4f6f7_100%)] text-[#102f46]">
      <header className="sticky top-0 z-20 border-b border-white/70 bg-white/85 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-7">
          <button onClick={() => router.push("/")} className="flex items-center gap-3">
            <img src="/spatdel.png" alt="SPATDEL" className="h-10 w-auto object-contain" />
            <span className="hidden rounded-full bg-[#e9f4ef] px-3 py-1 text-xs font-extrabold tracking-wide text-[#087b62] sm:inline">COMMUNITY PROFILE</span>
          </button>
          <button onClick={goBack} className="inline-flex items-center gap-2 rounded-full border border-[#d5dde2] px-4 py-2 text-sm font-semibold hover:bg-[#f5f7f8]">
            <ArrowLeft size={16} /> Back
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-7 sm:px-7 sm:py-10">
        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {error}
          </div>
        )}

        {profile && (
          <>
            <div className="relative isolate overflow-hidden rounded-[2rem] border border-white bg-white shadow-[0_24px_80px_-35px_rgba(16,47,70,0.28)]">
              <div className="h-28 bg-[linear-gradient(115deg,#073f36_0%,#087b62_52%,#8abca4_100%)] sm:h-36"><div className="absolute right-8 top-7 h-32 w-32 rounded-full border border-white/15 bg-white/5 blur-[1px] sm:right-20 sm:top-8 sm:h-44 sm:w-44"></div></div>
              <div className="p-6 sm:p-9">
              <div className="-mt-16 flex flex-col gap-5 sm:-mt-20 sm:flex-row sm:items-end">
                <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border-[5px] border-white bg-[#e8f0f4] text-[#102f46] shadow-xl sm:h-36 sm:w-36">
                  {profile.avatar_url ? <img src={profile.avatar_url} alt={profile.full_name || "Member"} className="h-full w-full object-cover" /> : <CircleUserRound size={54} strokeWidth={1.5} />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="break-words text-2xl font-black tracking-tight sm:text-4xl">
                      {profile.full_name?.trim() || "SPATDEL member"}
                    </h1>
                  </div>
                  {profile.username && <p className="mt-1 text-sm font-semibold text-[#687987]">@{profile.username}</p>}
                  <p className="mt-3 max-w-2xl whitespace-pre-wrap text-sm leading-7 text-[#687987] sm:text-base">
                    {profile.bio?.trim() || "This member hasn't added a bio yet."}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {currentUserId === profile.id ? (
                    <button onClick={() => router.push("/profile/edit")} className="rounded-full border border-[#d5e4dc] bg-[#f2f8f4] px-5 py-3 text-sm font-extrabold text-[#087b62] transition hover:bg-[#e5f2ea]">Edit profile</button>
                  ) : (
                    <button onClick={() => router.push(`/messages?user=${encodeURIComponent(profile.id)}`)} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#087b62] px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-[#087b62]/20 transition hover:-translate-y-0.5 hover:bg-[#066b55]">
                      <MessageCircle size={17} /> Message
                    </button>
                  )}
                </div>
              </div>
              </div>
            </div>

            <section className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="rounded-[1.75rem] border border-white bg-white/95 p-6 shadow-[0_18px_55px_-35px_rgba(16,47,70,0.25)] sm:p-8">
                <div className="mb-3 flex items-center gap-2">
                  <CircleUserRound size={20} className="text-[#087b62]" />
                  <h2 className="text-lg font-black">About {profile.full_name?.trim() || "this member"}</h2>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-7 text-[#687987]">
                  {profile.bio?.trim() || "This member hasn't added a bio yet."}
                </p>
              </div>
              <div className="rounded-[1.75rem] border border-white bg-white/95 p-6 shadow-[0_18px_55px_-35px_rgba(16,47,70,0.25)] sm:p-8">
                <h2 className="mb-5 text-lg font-black tracking-tight">Profile details</h2>
                <dl className="space-y-4 text-sm">
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-[#687987]">Username</dt>
                    <dd className="break-all text-right font-bold">{profile.username ? `@${profile.username}` : "Not set"}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-[#687987]">Profile photo</dt>
                    <dd className="text-right font-bold">{profile.avatar_url ? "Added" : "Not added"}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <dt className="flex items-center gap-1.5 text-[#687987]"><MapPin size={15} /> Location</dt>
                    <dd className="max-w-[60%] text-right font-bold">{profile.location?.trim() || "Not added"}</dd>
                  </div>
                  <div className="mt-5 rounded-2xl border border-[#e4eee8] bg-[#f2f8f4] p-4 text-xs leading-5 text-[#547064]">For privacy, personal phone numbers are not shown on public profiles. Use SPATDEL messaging to contact this member.</div>
                </dl>
                {currentUserId !== profile.id && (
                  <button
                    onClick={() => router.push(`/messages?user=${profile.id}`)}
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#087b62] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#066b55]"
                  >
                    <MessageCircle size={17} /> Message this member
                  </button>
                )}
              </div>
            </section>

            {(profile.role === "agent" || profile.role === "landlord") && (
              <section className="mt-10">
                <div className="mb-4 flex items-center gap-2">
                  <Building2 size={21} />
                  <h2 className="text-xl font-black">Approved properties</h2>
                  <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-[#687987]">{properties.length}</span>
                </div>
                {properties.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#cfd9de] bg-white p-7 text-center">
                    <Building2 className="mx-auto text-[#8a969f]" size={28} />
                    <p className="mt-3 font-bold">No approved properties yet</p>
                    <p className="mt-1 text-sm text-[#687987]">Approved listings from this agent or landlord will appear here.</p>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {properties.map((property) => (
                      <article key={property.id} className="group overflow-hidden rounded-[1.5rem] border border-white bg-white shadow-[0_18px_50px_-32px_rgba(16,47,70,0.35)] transition hover:-translate-y-1 hover:shadow-xl">
                        {property.image ? (
                          <img src={property.image} alt={property.title || "Property"} className="h-52 w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                        ) : (
                          <div className="flex h-48 items-center justify-center bg-[#e8f0f4] text-[#687987]"><Building2 size={36} /></div>
                        )}
                        <div className="p-5">
                          <span className="text-[10px] font-black uppercase tracking-wider text-[#087b62]">
                            {property.listing_purpose === "sale" ? "For sale" : "For rent"}
                          </span>
                          <h3 className="mt-1 text-lg font-bold">{property.title || "Property listing"}</h3>
                          <p className="mt-2 font-black">{property.price || "Contact for price"}</p>
                          {property.location && <p className="mt-2 flex items-center gap-1.5 text-sm text-[#687987]"><MapPin size={15} />{property.location}</p>}
                          <p className="mt-2 text-xs text-[#687987]">{property.beds ?? "—"} beds · {property.baths ?? "—"} baths</p>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </section>
    </main>
  );
}


export default function PublicProfilePage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-[#f8f7f2] text-[#102f46]">Loading profile...</main>}>
      <PublicProfileContent />
    </Suspense>
  );
}
