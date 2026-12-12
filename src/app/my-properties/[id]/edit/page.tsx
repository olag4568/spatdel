"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, ImagePlus, LoaderCircle, MapPin, Save, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type PropertyRecord = {
  id: string; title: string; price: string; beds: number; baths: number; sqm: string;
  image: string; images: string[]; flood: string; flood_risk: string | null;
  power: string; power_hours: string | null; location: string; type: string;
  listing_purpose: "rent" | "sale"; description: string | null;
  approval_status: "rejected" | "changes_requested" | "pending" | "approved";
  submitted_by: string; review_note: string | null;
};

const MAX_PHOTOS = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

export default function EditMyPropertyPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-[#f3f7f4]"><LoaderCircle className="animate-spin text-[#087b62]" size={30} /></main>}>
      <EditMyPropertyContent />
    </Suspense>
  );
}

function EditMyPropertyContent() {
  const params = useParams<{ id: string }>();
  const propertyId = params.id;
  const router = useRouter();
  const supabase = createClient();

  const [record, setRecord] = useState<PropertyRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [pricePeriod, setPricePeriod] = useState("per year");
  const [purpose, setPurpose] = useState<"rent" | "sale">("rent");
  const [location, setLocation] = useState("");
  const [type, setType] = useState("Apartment");
  const [beds, setBeds] = useState("2");
  const [baths, setBaths] = useState("1");
  const [sqm, setSqm] = useState("");
  const [description, setDescription] = useState("");
  const [flood, setFlood] = useState("Not sure");
  const [power, setPower] = useState("Not sure");
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<File[]>([]);

  // Load the selected listing once when the edit route opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    let active = true;
    async function load() {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) { router.replace("/login"); return; }
      const { data, error: queryError } = await supabase
        .from("properties")
        .select("id,title,price,beds,baths,sqm,image,images,flood,flood_risk,power,power_hours,location,type,listing_purpose,description,approval_status,submitted_by,review_note")
        .eq("id", propertyId)
        .eq("submitted_by", auth.user.id)
        .maybeSingle();
      if (!active) return;
      if (queryError || !data) {
        setError("This property could not be found, or you do not have permission to edit it.");
        setLoading(false);
        return;
      }
      const item = data as PropertyRecord;
      if (item.approval_status !== "rejected" && item.approval_status !== "changes_requested") {
        setError("This listing is not currently eligible for editing. Only listings that need changes can be resubmitted here.");
        setLoading(false);
        return;
      }
      setRecord(item);
      setTitle(item.title || "");
      const amount = item.price.match(/[\d,]+/g)?.join("") || "";
      setPrice(amount);
      setPurpose(item.listing_purpose || "rent");
      setPricePeriod(item.price.toLowerCase().includes("month") ? "per month" : "per year");
      setLocation(item.location || "");
      setType(item.type || "Apartment");
      setBeds(String(item.beds ?? 0));
      setBaths(String(item.baths ?? 0));
      setSqm(item.sqm && item.sqm !== "Not specified" ? item.sqm.replace(/[^\d.]/g, "") : "");
      setDescription(item.description || "");
      setFlood(item.flood_risk || item.flood || "Not sure");
      setPower(item.power_hours || item.power || "Not sure");
      setExistingImages(item.images?.length ? item.images : item.image ? [item.image] : []);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  function handlePhotoChange(files: FileList | null) {
    if (!files) return;
    const selected = Array.from(files);
    if (existingImages.length + newPhotos.length + selected.length > MAX_PHOTOS) {
      setError("You can keep or upload up to five photos in total."); return;
    }
    if (selected.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > MAX_FILE_SIZE)) {
      setError("Use JPG, PNG or WebP photos. Each photo must be 10 MB or smaller."); return;
    }
    setError("");
    setNewPhotos((current) => [...current, ...selected]);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record || saving) return;
    const amount = Number(price);
    const numericBeds = Number(beds);
    const numericBaths = Number(baths);
    const numericSqm = sqm.trim() ? Number(sqm) : null;
    if (!title.trim() || title.trim().length < 3 || !Number.isFinite(amount) || amount <= 0 || !location.trim()) {
      setError("Enter a valid title, price and location."); return;
    }
    if (!Number.isInteger(numericBeds) || numericBeds < 0 || !Number.isInteger(numericBaths) || numericBaths < 0 || (numericSqm !== null && (!Number.isFinite(numericSqm) || numericSqm <= 0))) {
      setError("Check the bedroom, bathroom and floor-area values."); return;
    }

    setSaving(true); setError(""); setNotice("");
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Please sign in again.");
      const uploaded: string[] = [];
      for (const file of newPhotos) {
        const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
        const objectPath = `${auth.user.id}/${record.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("property-images").upload(objectPath, file, { contentType: file.type, upsert: false });
        if (uploadError) throw new Error(`Photo upload failed: ${uploadError.message}`);
        const { data: publicUrl } = supabase.storage.from("property-images").getPublicUrl(objectPath);
        uploaded.push(publicUrl.publicUrl);
      }
      const finalImages = [...existingImages, ...uploaded];
      const formattedPrice = `₦${amount.toLocaleString("en-NG")} ${purpose === "sale" ? "total price" : pricePeriod}`;
      const { data: updatedRow, error: updateError } = await supabase
        .from("properties")
        .update({
          title: title.trim(), price: formattedPrice, beds: numericBeds, baths: numericBaths,
          sqm: numericSqm === null ? "Not specified" : `${numericSqm.toLocaleString("en-NG")} m²`,
          image: finalImages[0] || "", images: finalImages, flood, flood_risk: flood,
          power, power_hours: power, location: location.trim(), type,
          listing_purpose: purpose, description: description.trim() || null,
          approval_status: "pending",
        })
        .eq("id", record.id)
        .eq("submitted_by", auth.user.id)
        .in("approval_status", ["rejected", "changes_requested"])
        .select("id")
        .maybeSingle();
      if (updateError) throw new Error(updateError.message);
      if (!updatedRow) throw new Error("This listing is no longer eligible for resubmission. Refresh My Properties and try again.");
      setNotice("Your corrections have been submitted. The listing is now pending admin review.");
      setTimeout(() => router.push("/my-properties"), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't save your changes.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f3f7f4]"><LoaderCircle className="animate-spin text-[#087b62]" size={30} /></main>;

  return (
    <main className="min-h-screen bg-[#f3f7f4] text-[#17382e]">
      <header className="sticky top-0 z-20 border-b border-[#e2eae5] bg-white/90 backdrop-blur-xl">
        <div className="spatdel-page-container spatdel-page-container--compact flex items-center justify-between py-3.5">
          <img src="/spatdel.png" alt="SPATDEL" className="h-11 w-auto object-contain" />
          <button type="button" onClick={() => router.push("/my-properties")} className="inline-flex items-center gap-2 rounded-full border border-[#dce6df] px-4 py-2 text-sm font-bold"><ArrowLeft size={16} /> My properties</button>
        </div>
      </header>
      <section className="spatdel-page-container spatdel-page-container--compact py-8">
        <div className="rounded-[1.7rem] bg-[#123d31] p-6 text-white sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#bce5d1]">Listing correction</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Update your property details.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-[#d1e2da]">Make the requested corrections and resubmit. Your listing will return to the review queue and won't be published until approved.</p>
        </div>
        {record?.review_note && <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950"><p className="text-xs font-bold uppercase tracking-wide">Admin feedback</p><p className="mt-2 text-sm leading-6">{record.review_note}</p></div>}
        {error && <div role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
        {notice && <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 className="mr-2 inline" size={17} />{notice}</div>}
        {record && (record.approval_status === "rejected" || record.approval_status === "changes_requested") && <form onSubmit={handleSubmit} className="mt-6 space-y-5 rounded-[1.6rem] border border-[#e2eae5] bg-white p-5 shadow-sm sm:p-7">
          <div><label htmlFor="edit-title" className="text-sm font-bold">Property title *</label><input id="edit-title" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} className="mt-2 w-full rounded-xl border border-[#d5e0d9] px-4 py-3 text-sm outline-none focus:border-[#087b62]" /></div>
          <div><label htmlFor="edit-purpose" className="text-sm font-bold">Listing purpose</label><select id="edit-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value as "rent" | "sale")} className="mt-2 w-full rounded-xl border border-[#d5e0d9] bg-white px-4 py-3 text-sm"><option value="rent">For rent</option><option value="sale">For sale</option></select></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="edit-price" className="text-sm font-bold">Price in naira *</label><input id="edit-price" required type="number" min="1" value={price} onChange={(e) => setPrice(e.target.value)} className="mt-2 w-full rounded-xl border border-[#d5e0d9] px-4 py-3 text-sm" /></div>
            <div><label htmlFor="edit-period" className="text-sm font-bold">Price period</label><select id="edit-period" disabled={purpose === "sale"} value={pricePeriod} onChange={(e) => setPricePeriod(e.target.value)} className="mt-2 w-full rounded-xl border border-[#d5e0d9] bg-white px-4 py-3 text-sm disabled:bg-slate-100"><option value="per year">Per year</option><option value="per month">Per month</option></select></div>
          </div>
          <div><label htmlFor="edit-location" className="text-sm font-bold">Full location *</label><div className="relative mt-2"><MapPin size={16} className="absolute left-4 top-3.5 text-slate-400" /><input id="edit-location" required maxLength={200} value={location} onChange={(e) => setLocation(e.target.value)} className="w-full rounded-xl border border-[#d5e0d9] py-3 pl-11 pr-4 text-sm" /></div></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="edit-type" className="text-sm font-bold">Property type</label><select id="edit-type" value={type} onChange={(e) => setType(e.target.value)} className="mt-2 w-full rounded-xl border border-[#d5e0d9] bg-white px-4 py-3 text-sm">{["Apartment","Flat","Duplex","House","Self-contain","Land","Commercial","Short-let"].map((v) => <option key={v}>{v}</option>)}</select></div>
            <div><label htmlFor="edit-sqm" className="text-sm font-bold">Floor area (m²)</label><input id="edit-sqm" type="number" min="0.1" step="0.1" value={sqm} onChange={(e) => setSqm(e.target.value)} className="mt-2 w-full rounded-xl border border-[#d5e0d9] px-4 py-3 text-sm" /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2"><div><label htmlFor="edit-beds" className="text-sm font-bold">Bedrooms</label><input id="edit-beds" type="number" min="0" value={beds} onChange={(e) => setBeds(e.target.value)} className="mt-2 w-full rounded-xl border border-[#d5e0d9] px-4 py-3 text-sm" /></div><div><label htmlFor="edit-baths" className="text-sm font-bold">Bathrooms</label><input id="edit-baths" type="number" min="0" value={baths} onChange={(e) => setBaths(e.target.value)} className="mt-2 w-full rounded-xl border border-[#d5e0d9] px-4 py-3 text-sm" /></div></div>
          <div><label htmlFor="edit-description" className="text-sm font-bold">Description</label><textarea id="edit-description" rows={5} maxLength={3000} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-2 w-full rounded-xl border border-[#d5e0d9] px-4 py-3 text-sm leading-6" /></div>
          <div className="grid gap-4 sm:grid-cols-2"><div><label htmlFor="edit-flood" className="text-sm font-bold">Flood risk</label><select id="edit-flood" value={flood} onChange={(e) => setFlood(e.target.value)} className="mt-2 w-full rounded-xl border border-[#d5e0d9] bg-white px-4 py-3 text-sm">{["Not sure","Low","Moderate","High"].map((v) => <option key={v}>{v}</option>)}</select></div><div><label htmlFor="edit-power" className="text-sm font-bold">Electricity supply</label><select id="edit-power" value={power} onChange={(e) => setPower(e.target.value)} className="mt-2 w-full rounded-xl border border-[#d5e0d9] bg-white px-4 py-3 text-sm">{["Not sure","Less than 6 hours/day","6–12 hours/day","12–18 hours/day","18+ hours/day"].map((v) => <option key={v}>{v}</option>)}</select></div></div>
          <div>
            <p className="text-sm font-bold">Property photos (up to five)</p>
            {existingImages.length > 0 && <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{existingImages.map((url, index) => <div key={url} className="relative overflow-hidden rounded-xl border border-[#e2eae5]"><img src={url} alt={`Property photo ${index + 1}`} className="h-32 w-full object-cover" /><button type="button" onClick={() => setExistingImages((items) => items.filter((item) => item !== url))} aria-label="Remove photo" className="absolute right-2 top-2 rounded-full bg-white/95 p-2 text-rose-600 shadow"><Trash2 size={15} /></button></div>)}</div>}
            <label htmlFor="edit-photos" className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#cbd7dd] bg-[#fafbfb] p-5 text-sm font-bold text-[#087b62]"><ImagePlus size={18} /> Add photos<input id="edit-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => handlePhotoChange(e.target.files)} className="sr-only" /></label>
            {newPhotos.length > 0 && <div className="mt-3 flex items-center justify-between rounded-xl bg-[#f2f7f3] p-3 text-xs"><span>{newPhotos.length} new photo(s) selected</span><button type="button" onClick={() => setNewPhotos([])} className="font-bold text-rose-600">Clear new photos</button></div>}
          </div>
          <div className="rounded-xl bg-[#f2f7f3] p-4 text-sm leading-6 text-[#5d7266]">Submitting these corrections changes the status to <strong>Under review</strong>. Admin feedback is retained for reference.</div>
          <button type="submit" disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#087b62] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#066851] disabled:opacity-60">{saving ? <LoaderCircle className="animate-spin" size={18} /> : <Save size={18} />}{saving ? "Saving and resubmitting..." : "Save changes and resubmit"}</button>
        </form>}
      </section>
    </main>
  );
}
