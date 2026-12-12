"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BarChart3,
  Building2,
  CheckCircle2,
  FileWarning,
  Home,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  User,
  Users,
  X,
  MapPin,
  BedDouble,
  Bath,
  Ruler,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type UserRole = "tenant" | "agent" | "landlord" | "chairman" | "admin";

type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: UserRole;
  created_at?: string | null;
};

type ChairmanApplication = {
  id: string;
  user_id: string;
  community_id: string | null;
  community_name: string;
  country: string;
  state: string;
  local_government: string;
  phone: string | null;
  reason: string | null;
  leadership_experience: string | null;
  improvement_plan: string | null;
  declaration_accepted: boolean;
  review_note: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  applicant_name?: string;
  applicant_email?: string;
};

const SPATDEL_COUNTRIES = ["Argentina","Australia","Austria","Bangladesh","Belgium","Botswana","Brazil","Cameroon","Canada","China","Colombia","Denmark","Egypt","Ethiopia","Finland","France","Germany","Ghana","India","Indonesia","Ireland","Israel","Italy","Ivory Coast","Jamaica","Japan","Kenya","Malaysia","Mexico","Morocco","Nepal","Netherlands","New Zealand","Nigeria","Norway","Pakistan","Philippines","Poland","Portugal","Rwanda","Saudi Arabia","Senegal","Singapore","South Africa","South Korea","Spain","Sri Lanka","Sweden","Switzerland","Tanzania","Thailand","Turkey","Uganda","Ukraine","United Arab Emirates","United Kingdom","United States","Vietnam","Zambia","Zimbabwe"];

function normalizeCommunityLocation(value: string | null | undefined) {
  return (value || "").trim().toLocaleLowerCase();
}

function communityMatchesApplication(community: CommunityOption, application: ChairmanApplication) {
  return community.status === "active" &&
    normalizeCommunityLocation(community.country) === normalizeCommunityLocation(application.country) &&
    normalizeCommunityLocation(community.state) === normalizeCommunityLocation(application.state) &&
    normalizeCommunityLocation(community.local_government) === normalizeCommunityLocation(application.local_government);
}

type CommunityOption = {
  id: string;
  name: string;
  state: string | null;
  country: string | null;
  local_government: string | null;
  status: "active" | "inactive" | "pending";
};

type ChairmanAssignment = {
  id: string;
  community_id: string;
  chairman_id: string;
  chairman_name: string;
  chairman_email: string | null;
};

type CommunityMembership = {
  id: string;
  community_id: string;
  member_id: string;
  status: "active" | "pending" | "suspended";
  joined_at: string;
  member_name: string;
  member_email: string | null;
};

type CommunityReport = {
  id: string;
  reporter_id: string;
  target_type: "post" | "comment" | "message";
  target_id: string;
  reason: string;
  status: "open" | "resolved";
  created_at: string;
  reporter_name?: string;
  target_content?: string;
};

type Property = {
  id: string;
  title: string;
  price: string;
  beds: number;
  baths: number;
  sqm: string;
  image: string;
  flood: string;
  power: string;
  verified?: boolean | null;
  location?: string | null;
  type?: string | null;
  listing_purpose?: "rent" | "sale" | null;
  flood_risk?: string | null;
  power_hours?: string | null;
  description?: string | null;
  created_at?: string | null;
  approval_status?: "pending" | "approved" | "rejected" | "changes_requested" | null;
  submitted_by?: string | null;
  review_note?: string | null;
  images?: string[] | null;
};

export default function AdminDashboard() {
  const router = useRouter();
  const supabase = createClient();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [communityReports, setCommunityReports] = useState<CommunityReport[]>([]);
  const [chairmanApplications, setChairmanApplications] = useState<ChairmanApplication[]>([]);
  const [communities, setCommunities] = useState<CommunityOption[]>([]);
  const [chairmanAssignments, setChairmanAssignments] = useState<ChairmanAssignment[]>([]);
  const [communityMemberships, setCommunityMemberships] = useState<CommunityMembership[]>([]);
  const [selectedChairmanByCommunity, setSelectedChairmanByCommunity] = useState<Record<string, string>>({});
  const [assigningChairmanCommunityId, setAssigningChairmanCommunityId] = useState<string | null>(null);
  const [updatingMembershipId, setUpdatingMembershipId] = useState<string | null>(null);
  const [selectedCommunityByApplication, setSelectedCommunityByApplication] = useState<Record<string, string>>({});
  const [reviewNoteByApplication, setReviewNoteByApplication] = useState<Record<string, string>>({});
  const [loadingChairmanApplications, setLoadingChairmanApplications] = useState(false);
  const [reviewingApplicationId, setReviewingApplicationId] = useState<string | null>(null);
  const [newCommunityName, setNewCommunityName] = useState("");
  const [newCommunityDescription, setNewCommunityDescription] = useState("");
  const [newCommunityAddress, setNewCommunityAddress] = useState("");
  const [newCommunityPhone, setNewCommunityPhone] = useState("");
  const [newCommunityRules, setNewCommunityRules] = useState("");
  const [newCommunityStatus, setNewCommunityStatus] = useState<"active" | "inactive">("active");
  const [newCommunityCountry, setNewCommunityCountry] = useState("");
  const [newCommunityRegions, setNewCommunityRegions] = useState<string[]>([]);

  useEffect(() => {
    const country = newCommunityCountry.trim();
    if (!country) { setNewCommunityRegions([]); return; }
    const controller = new AbortController();
    fetch("https://countriesnow.space/api/v0.1/countries/states", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ country }),
      signal: controller.signal,
    })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => {
        const states = result?.data?.states;
        setNewCommunityRegions(Array.isArray(states) ? states.map((item: { name?: string }) => item.name).filter((name: unknown): name is string => typeof name === "string") : []);
      })
      .catch(() => { if (!controller.signal.aborted) setNewCommunityRegions([]); });
    return () => controller.abort();
  }, [newCommunityCountry]);
  const [newCommunityState, setNewCommunityState] = useState("");
  const [newCommunityLga, setNewCommunityLga] = useState("");
  const [creatingCommunity, setCreatingCommunity] = useState(false);
  const [deletingCommunityId, setDeletingCommunityId] = useState<string | null>(null);
  const [updatingCommunityId, setUpdatingCommunityId] = useState<string | null>(null);
  const [loadingReports, setLoadingReports] = useState(false);
  const [resolvingReportId, setResolvingReportId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingProperties, setLoadingProperties] = useState(false);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] =
    useState<"all" | UserRole>("all");

  const [propertySearch, setPropertySearch] = useState("");
  const [propertyFilter, setPropertyFilter] =
    useState<"all" | "verified" | "pending">("all");

  const [updatingRoleId, setUpdatingRoleId] =
    useState<string | null>(null);

  const [updatingPropertyId, setUpdatingPropertyId] =
    useState<string | null>(null);

  const [selectedProperty, setSelectedProperty] =
    useState<Property | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAdminData = useCallback(async () => {
    setError("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace("/login");
      return;
    }

    const { data: adminProfile, error: profileError } =
      await supabase
        .from("profiles")
        .select("id, full_name, role, created_at")
        .eq("id", user.id)
        .single();

    if (profileError || !adminProfile) {
      router.replace("/");
      return;
    }

    if (adminProfile.role !== "admin") {
      router.replace("/");
      return;
    }

    setProfile({ ...adminProfile, email: user.email ?? null });

    setLoadingUsers(true);

    const { data: allUsers, error: usersError } = await supabase.rpc(
      "spatdel_admin_get_profiles"
    );

    if (usersError) {
      setError(
        `Could not load users: ${usersError.message}`
      );
    } else {
      setUsers(allUsers || []);
    }

    setLoadingUsers(false);

    setLoadingProperties(true);

    const { data: propertyData, error: propertyError } = await supabase.rpc(
      "spatdel_admin_get_properties"
    );

    if (propertyError) {
      setError((current) =>
        current
          ? `${current} Properties: ${propertyError.message}`
          : `Could not load properties: ${propertyError.message}`
      );
    } else {
      setProperties(propertyData || []);
    }

    setLoadingProperties(false);

    setLoadingReports(true);
    const { data: reportData, error: reportsError } = await supabase
      .from("spatdel_community_reports")
      .select("id, reporter_id, target_type, target_id, reason, status, created_at")
      .order("created_at", { ascending: false })
      .limit(100);

    if (reportsError) {
      setError((current) =>
        current
          ? `${current} Community reports: ${reportsError.message}`
          : `Could not load community reports: ${reportsError.message}`
      );
    } else {
      const rows = (reportData || []) as CommunityReport[];
      const targetIds = (type: CommunityReport["target_type"]) =>
        rows.filter((report) => report.target_type === type).map((report) => report.target_id);

      const [postsResult, commentsResult, messagesResult] = await Promise.all([
        targetIds("post").length
          ? supabase.from("spatdel_community_posts").select("id, body").in("id", targetIds("post"))
          : Promise.resolve({ data: [], error: null }),
        targetIds("comment").length
          ? supabase.from("spatdel_community_comments").select("id, body").in("id", targetIds("comment"))
          : Promise.resolve({ data: [], error: null }),
        targetIds("message").length
          ? supabase.from("spatdel_community_messages").select("id, body").in("id", targetIds("message"))
          : Promise.resolve({ data: [], error: null }),
      ]);

      const contentById = new Map<string, string>();
      for (const item of [...(postsResult.data || []), ...(commentsResult.data || []), ...(messagesResult.data || [])]) {
        contentById.set(item.id, item.body);
      }

      const reporterIds = Array.from(new Set(rows.map((report) => report.reporter_id)));
      const { data: reporterProfiles } = reporterIds.length
        ? await supabase.from("profiles").select("id, full_name").in("id", reporterIds)
        : { data: [] };
      const reporterNameById = new Map(
        (reporterProfiles || []).map((item) => [item.id, item.full_name || "SPATDEL member"])
      );

      setCommunityReports(rows.map((report) => ({
        ...report,
        reporter_name: reporterNameById.get(report.reporter_id) || "SPATDEL member",
        target_content: contentById.get(report.target_id) || "[Content unavailable or already deleted]",
      })));
    }
    setLoadingReports(false);

    setLoadingChairmanApplications(true);
    const [applicationsResult, communitiesResult, assignmentsResult, membershipsResult] = await Promise.all([
      supabase
        .from("chairman_applications")
        .select("id, user_id, community_id, community_name, country, state, local_government, phone, reason, leadership_experience, improvement_plan, declaration_accepted, review_note, status, created_at")
        .order("created_at", { ascending: false }),
      supabase
        .from("communities")
        .select("id, name, country, state, local_government, status")
        .order("name", { ascending: true }),
      supabase
        .from("community_chairmen")
        .select("id, community_id, chairman_id, profiles!community_chairmen_chairman_id_fkey(full_name, email)"),
      supabase
        .from("community_memberships")
        .select("id, community_id, member_id, status, joined_at, profiles!community_memberships_member_id_fkey(full_name, email)")
        .order("joined_at", { ascending: false }),
    ]);

    if (applicationsResult.error) {
      setError((current) =>
        current
          ? `${current} Chairman applications: ${applicationsResult.error.message}`
          : `Could not load chairman applications: ${applicationsResult.error.message}`
      );
    } else {
      const applicationRows = (applicationsResult.data || []) as ChairmanApplication[];
      const adminUsers = (allUsers || []) as Profile[];
      const applicantById = new Map<string, Profile>(
        adminUsers.map((item): [string, Profile] => [item.id, item])
      );
      setChairmanApplications(applicationRows.map((application) => ({
        ...application,
        applicant_name: applicantById.get(application.user_id)?.full_name || "SPATDEL member",
        applicant_email: applicantById.get(application.user_id)?.email || "",
      })));
      setSelectedCommunityByApplication((current) => ({
        ...Object.fromEntries(applicationRows.map((application) => [application.id, application.community_id || ""])),
        ...current,
      }));
    }

    if (communitiesResult.error) {
      setError((current) =>
        current
          ? `${current} Communities: ${communitiesResult.error.message}`
          : `Could not load communities: ${communitiesResult.error.message}`
      );
    } else {
      setCommunities((communitiesResult.data || []) as CommunityOption[]);
    }
    if (assignmentsResult.error) {
      setError((current) => current ? `${current} Chairman assignments: ${assignmentsResult.error.message}` : `Could not load chairman assignments: ${assignmentsResult.error.message}`);
    } else {
      setChairmanAssignments((assignmentsResult.data || []).map((row: any) => ({
        id: row.id,
        community_id: row.community_id,
        chairman_id: row.chairman_id,
        chairman_name: row.profiles?.full_name || "SPATDEL chairman",
        chairman_email: row.profiles?.email || null,
      })));
    }

    if (membershipsResult.error) {
      setError((current) => current ? `${current} Memberships: ${membershipsResult.error.message}` : `Could not load community memberships: ${membershipsResult.error.message}`);
    } else {
      setCommunityMemberships((membershipsResult.data || []).map((row: any) => ({
        id: row.id,
        community_id: row.community_id,
        member_id: row.member_id,
        status: row.status,
        joined_at: row.joined_at,
        member_name: row.profiles?.full_name || "SPATDEL member",
        member_email: row.profiles?.email || null,
      })));
    }

    setLoadingChairmanApplications(false);
    setLoading(false);
  }, [router, supabase]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  async function changeUserRole(
    userId: string,
    newRole: UserRole
  ) {
    if (userId === profile?.id) {
      setError(
        "You cannot change your own admin role here."
      );
      return;
    }

    setError("");
    setSuccess("");
    setUpdatingRoleId(userId);

    const { error: updateError } = await supabase.rpc(
      "spatdel_admin_update_user_role",
      { target_user_id: userId, new_role: newRole }
    );

    if (updateError) {
      setError(
        `Could not update role: ${updateError.message}`
      );
      setUpdatingRoleId(null);
      return;
    }

    setUsers((currentUsers) =>
      currentUsers.map((user) =>
        user.id === userId
          ? { ...user, role: newRole }
          : user
      )
    );

    setSuccess("User role updated successfully.");
    setUpdatingRoleId(null);

    setTimeout(() => {
      setSuccess("");
    }, 3000);
  }

  async function deleteProperty(property: Property) {
    const confirmed = window.confirm(
      `Delete "${property.title}" permanently? This cannot be undone.`
    );
    if (!confirmed) return;

    setError("");
    setSuccess("");
    setUpdatingPropertyId(property.id);

    const { error: deleteError } = await supabase
      .from("properties")
      .delete()
      .eq("id", property.id);

    if (deleteError) {
      setError(`Could not delete property: ${deleteError.message}`);
      setUpdatingPropertyId(null);
      return;
    }

    setProperties((current) => current.filter((item) => item.id !== property.id));
    setSelectedProperty((current) => current?.id === property.id ? null : current);
    setSuccess("Property deleted successfully.");
    setUpdatingPropertyId(null);
  }

  async function togglePropertyVerification(
    property: Property
  ) {
    setError("");
    setSuccess("");
    setUpdatingPropertyId(property.id);

    const nextVerified = property.verified !== true;

    const { error: updateError } = await supabase
      .from("properties")
      .update({
        verified: nextVerified,
        approval_status: nextVerified ? "approved" : "pending",
        reviewed_by: nextVerified ? profile?.id ?? null : null,
        reviewed_at: nextVerified ? new Date().toISOString() : null,
      })
      .eq("id", property.id);

    if (updateError) {
      setError(
        `Could not update property verification: ${updateError.message}`
      );
      setUpdatingPropertyId(null);
      return;
    }

    setProperties((currentProperties) =>
      currentProperties.map((item) =>
        item.id === property.id
          ? {
              ...item,
              verified: nextVerified,
              approval_status: nextVerified ? "approved" : "pending",
              reviewed_by: nextVerified ? profile?.id ?? null : null,
              reviewed_at: nextVerified ? new Date().toISOString() : null,
            }
          : item
      )
    );

    setSelectedProperty((current) =>
      current?.id === property.id
        ? {
            ...current,
            verified: nextVerified,
          }
        : current
    );

    setSuccess(
      nextVerified
        ? "Property verified successfully."
        : "Property moved back to pending."
    );

    setUpdatingPropertyId(null);

    setTimeout(() => {
      setSuccess("");
    }, 3000);
  }

  function useChairmanApplicationLocation(application: ChairmanApplication) {
    setNewCommunityName(application.community_name);
    setNewCommunityCountry(application.country);
    setNewCommunityState(application.state);
    setNewCommunityLga(application.local_government);
    setError("");
    setSuccess("Chairman location copied into the community form. Review it, then create the community.");
  }

  async function createCommunity() {
    const name = newCommunityName.trim();
    const country = newCommunityCountry.trim();
    const state = newCommunityState.trim();
    const localGovernment = newCommunityLga.trim();
    if (!name || !country || !state || !localGovernment) {
      setError("Enter the country, region/state, administrative area, and community name.");
      return;
    }

    setError("");
    setSuccess("");
    setCreatingCommunity(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error: createError } = await supabase
      .from("communities")
      .insert({
        name,
        description: newCommunityDescription.trim() || null,
        address: newCommunityAddress.trim() || null,
        contact_phone: newCommunityPhone.trim() || null,
        rules: newCommunityRules.trim() || null,
        country,
        state,
        local_government: localGovernment,
        status: newCommunityStatus,
        created_by: user?.id ?? null,
      })
      .select("id, name, country, state, local_government, status")
      .single();

    if (createError || !data) {
      setError(`Could not create community: ${createError?.message || "No community returned"}`);
      setCreatingCommunity(false);
      return;
    }

    setCommunities((current) => [...current, data as CommunityOption].sort((a, b) => a.name.localeCompare(b.name)));
    setNewCommunityName("");
    setNewCommunityDescription("");
    setNewCommunityAddress("");
    setNewCommunityPhone("");
    setNewCommunityRules("");
    setNewCommunityStatus("active");
    setNewCommunityCountry("");
    setNewCommunityState("");
    setNewCommunityLga("");
    setSuccess("Community created successfully.");
    setCreatingCommunity(false);
  }

  async function toggleCommunityStatus(community: CommunityOption) {
    const nextStatus = community.status === "active" ? "inactive" : "active";
    const actionLabel = nextStatus === "active" ? "Reactivate" : "Deactivate";
    const confirmed = window.confirm(actionLabel + ' "' + community.name + '"? ' + (nextStatus === "inactive" ? "Members will no longer see it as an active community. Existing records will be retained." : "It will become available to members again."));
    if (!confirmed) return;
    setError("");
    setSuccess("");
    setUpdatingCommunityId(community.id);
    const { error: updateError } = await supabase.from("communities").update({ status: nextStatus }).eq("id", community.id);
    if (updateError) {
      setError("Could not " + (nextStatus === "active" ? "reactivate" : "deactivate") + " community: " + updateError.message);
      setUpdatingCommunityId(null);
      return;
    }
    setCommunities((current) => current.map((item) => item.id === community.id ? { ...item, status: nextStatus } : item));
    setSuccess('Community "' + community.name + '" ' + (nextStatus === "active" ? "reactivated" : "deactivated") + " successfully.");
    setUpdatingCommunityId(null);
  }
  async function deleteCommunity(community: CommunityOption) {
    const confirmed = window.confirm(
      `Delete "${community.name}" permanently? Any chairman assignment to this community will also be removed.`
    );
    if (!confirmed) return;

    setError("");
    setSuccess("");
    setDeletingCommunityId(community.id);

    const { error: deleteError } = await supabase
      .from("communities")
      .delete()
      .eq("id", community.id);

    if (deleteError) {
      setError(`Could not delete community: ${deleteError.message}`);
      setDeletingCommunityId(null);
      return;
    }

    setCommunities((current) => current.filter((item) => item.id !== community.id));
    setSelectedCommunityByApplication((current) => {
      const next = { ...current };
      for (const [applicationId, selectedId] of Object.entries(next)) {
        if (selectedId === community.id) delete next[applicationId];
      }
      return next;
    });
    setSuccess(`Community "${community.name}" deleted successfully.`);
    setDeletingCommunityId(null);
  }

  async function reviewChairmanApplication(application: ChairmanApplication, decision: "approved" | "rejected") {
    const communityId = selectedCommunityByApplication[application.id] || application.community_id || "";
    if (decision === "approved" && !communityId) {
      setError("Choose a community before approving and assigning this chairman.");
      return;
    }
    if (decision === "approved") {
      const selectedCommunity = communities.find((community) => community.id === communityId);
      if (!selectedCommunity || !communityMatchesApplication(selectedCommunity, application)) {
        setError("Choose the active community in the applicant's submitted location.");
        return;
      }
    }

    setError("");
    setSuccess("");
    setReviewingApplicationId(application.id);

    const { error: reviewError } = await supabase.rpc(
      "spatdel_admin_review_chairman_application",
      {
        target_application_id: application.id,
        target_community_id: communityId || null,
        decision,
        admin_note: reviewNoteByApplication[application.id]?.trim() || null,
      }
    );

    if (reviewError) {
      setError(`Could not ${decision === "approved" ? "approve" : "reject"} application: ${reviewError.message}`);
      setReviewingApplicationId(null);
      return;
    }

    await loadAdminData();
    setSuccess(decision === "approved"
      ? "Chairman application approved and the applicant assigned to the community."
      : "Chairman application rejected.");
    setReviewingApplicationId(null);
  }

  async function assignChairman(community: CommunityOption) {
    const chairmanId = selectedChairmanByCommunity[community.id];
    if (!chairmanId) {
      setError("Select a chairman to assign to this community.");
      return;
    }
    const chairman = users.find((item) => item.id === chairmanId && item.role === "chairman");
    if (!chairman) {
      setError("Only users with the chairman role can be assigned here.");
      return;
    }
    setError("");
    setSuccess("");
    setAssigningChairmanCommunityId(community.id);
    const { data: { user } } = await supabase.auth.getUser();
    const { error: assignmentError } = await supabase.from("community_chairmen").upsert({
      community_id: community.id,
      chairman_id: chairmanId,
      assigned_by: user?.id ?? null,
    }, { onConflict: "community_id,chairman_id" });
    if (assignmentError) {
      setError(`Could not assign chairman: ${assignmentError.message}`);
      setAssigningChairmanCommunityId(null);
      return;
    }
    setChairmanAssignments((current) => current.some((item) => item.community_id === community.id && item.chairman_id === chairmanId) ? current : [...current, {
      id: `${community.id}-${chairmanId}`,
      community_id: community.id,
      chairman_id: chairmanId,
      chairman_name: chairman.full_name || "SPATDEL chairman",
      chairman_email: chairman.email,
    }]);
    setSelectedChairmanByCommunity((current) => ({ ...current, [community.id]: "" }));
    setSuccess(`${chairman.full_name || "Chairman"} assigned to ${community.name}.`);
    setAssigningChairmanCommunityId(null);
  }

  async function removeChairmanAssignment(assignment: ChairmanAssignment) {
    const confirmed = window.confirm(`Remove ${assignment.chairman_name} from this community?`);
    if (!confirmed) return;
    setError("");
    setSuccess("");
    const { error: removeError } = await supabase.from("community_chairmen").delete().eq("community_id", assignment.community_id).eq("chairman_id", assignment.chairman_id);
    if (removeError) {
      setError(`Could not remove chairman assignment: ${removeError.message}`);
      return;
    }
    setChairmanAssignments((current) => current.filter((item) => item.id !== assignment.id));
    setSuccess(`${assignment.chairman_name} was removed from the community assignment.`);
  }

  async function updateMembershipStatus(membership: CommunityMembership, nextStatus: CommunityMembership["status"]) {
    setError("");
    setSuccess("");
    setUpdatingMembershipId(membership.id);
    const { error: updateError } = await supabase.from("community_memberships").update({ status: nextStatus }).eq("id", membership.id);
    if (updateError) {
      setError(`Could not update membership: ${updateError.message}`);
      setUpdatingMembershipId(null);
      return;
    }
    setCommunityMemberships((current) => current.map((item) => item.id === membership.id ? { ...item, status: nextStatus } : item));
    setSuccess(`${membership.member_name}'s membership is now ${nextStatus}.`);
    setUpdatingMembershipId(null);
  }

  async function resolveCommunityReport(reportId: string) {
    setError("");
    setSuccess("");
    setResolvingReportId(reportId);
    const { error: resolveError } = await supabase
      .from("spatdel_community_reports")
      .update({ status: "resolved" })
      .eq("id", reportId);
    if (resolveError) {
      setError(`Could not resolve report: ${resolveError.message}`);
    } else {
      setCommunityReports((current) =>
        current.map((report) => report.id === reportId ? { ...report, status: "resolved" } : report)
      );
      setSuccess("Community report marked as reviewed.");
    }
    setResolvingReportId(null);
  }

  const tenantCount = users.filter(
    (user) => user.role === "tenant"
  ).length;

  const agentCount = users.filter(
    (user) => user.role === "agent"
  ).length;

  const landlordCount = users.filter(
    (user) => user.role === "landlord"
  ).length;

  const adminCount = users.filter(
    (user) => user.role === "admin"
  ).length;

  const verifiedProperties = properties.filter(
    (property) => property.verified === true
  ).length;

  const pendingProperties = properties.filter(
    (property) => property.verified !== true
  ).length;

  const filteredUsers = users.filter((user) => {
    const searchValue = search.toLowerCase().trim();

    const matchesSearch =
      !searchValue ||
      (user.full_name || "")
        .toLowerCase()
        .includes(searchValue) ||
      (user.email || "")
        .toLowerCase()
        .includes(searchValue);

    const matchesRole =
      roleFilter === "all" ||
      user.role === roleFilter;

    return matchesSearch && matchesRole;
  });

  const filteredProperties = properties.filter(
    (property) => {
      const searchValue =
        propertySearch.toLowerCase().trim();

      const matchesSearch =
        !searchValue ||
        property.title
          .toLowerCase()
          .includes(searchValue) ||
        (property.location || "")
          .toLowerCase()
          .includes(searchValue) ||
        (property.type || "")
          .toLowerCase()
          .includes(searchValue);

      const matchesStatus =
        propertyFilter === "all" ||
        (propertyFilter === "verified" &&
          property.verified === true) ||
        (propertyFilter === "pending" &&
          property.verified !== true);

      return matchesSearch && matchesStatus;
    }
  );

  function scrollToProperties() {
    document
      .getElementById("property-management")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
  }

  function scrollToUsers() {
    document
      .getElementById("user-management")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f8f7f2] text-[#102f46]">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-[#102f46]/20 border-t-[#087b62]" />

          <p className="mt-4 text-sm text-[#71808a]">
            Loading admin dashboard...
          </p>
        </div>
      </main>
    );
  }

  if (!profile) {
    return null;
  }

  return (
    <main className="min-h-screen bg-[#f4f7f6] text-[#142c28]">
      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b border-[#102f46]/10 bg-white/95 shadow-sm backdrop-blur-xl">
        <div className="spatdel-page-container flex h-[76px] items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push("/")}
              className="flex items-center"
            >
              <img
                src="/spatdel.png"
                alt="SPATDEL"
                className="h-12 w-auto object-contain"
              />
            </button>

            <div className="hidden h-8 w-px bg-[#102f46]/10 sm:block" />

            <div className="hidden sm:block">
              <p className="text-xs font-bold uppercase tracking-wider text-[#087b62]">
                Administration
              </p>

              <p className="text-sm font-bold">
                Control Center
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-bold">
                {profile.full_name || "Admin"}
              </p>

              <p className="text-xs text-[#71808a]">
                Administrator
              </p>
            </div>

            <button
              onClick={handleSignOut}
              className="flex items-center gap-2 rounded-lg border border-[#102f46]/10 px-3 py-2 text-sm font-bold transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
            >
              <LogOut size={17} />

              <span className="hidden sm:inline">
                Sign out
              </span>
            </button>
          </div>
        </div>
      </header>

      <nav aria-label="Admin sections" className="sticky top-[76px] z-30 border-b border-[#102f46]/10 bg-white/90 backdrop-blur-lg">
        <div className="spatdel-page-container flex gap-2 overflow-x-auto py-3 text-xs font-bold text-[#61736e]">
          <a href="#overview" className="shrink-0 rounded-full bg-[#e7f3ed] px-4 py-2 text-[#087b62]">Overview</a>
          <a href="#community-overview" className="shrink-0 rounded-full px-4 py-2 transition hover:bg-[#f1f5f2] hover:text-[#087b62]">Community overview</a>
          <a href="#chairman-applications" className="shrink-0 rounded-full px-4 py-2 transition hover:bg-[#f1f5f2] hover:text-[#087b62]">Community setup</a>
          <a href="#community-people" className="shrink-0 rounded-full px-4 py-2 transition hover:bg-[#f1f5f2] hover:text-[#087b62]">Chairmen & members</a>
          <a href="#community-moderation" className="shrink-0 rounded-full px-4 py-2 transition hover:bg-[#f1f5f2] hover:text-[#087b62]">Reports</a>
          <a href="#user-management" className="shrink-0 rounded-full px-4 py-2 transition hover:bg-[#f1f5f2] hover:text-[#087b62]">Users</a>
          <a href="#property-management" className="shrink-0 rounded-full px-4 py-2 transition hover:bg-[#f1f5f2] hover:text-[#087b62]">Properties</a>
        </div>
      </nav>

      {/* CONTENT */}
      <section id="overview" className="spatdel-page-container py-8 sm:py-10">
        {/* TITLE */}
        <div className="mb-8 rounded-[28px] bg-gradient-to-br from-[#102f46] via-[#123e3a] to-[#087b62] p-6 text-white shadow-lg shadow-[#102f46]/10 sm:p-8">
          <div className="flex items-center gap-2 text-sm text-white/60">
            <button
              onClick={() => router.push("/")}
              className="flex items-center gap-1 hover:text-white"
            >
              <ArrowLeft size={15} />
              Home
            </button>

            <span>/</span>

            <span className="text-white">Admin Dashboard</span>
          </div>

          <div className="mt-5 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#9ce6c4]">
                SPATDEL ADMIN
              </p>

              <h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-4xl lg:text-5xl">
                Platform Control Center
              </h1>

              <p className="mt-3 max-w-2xl text-sm leading-7 text-white/70">
                Oversee your marketplace, community operations, members and property listings from one place.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={loadAdminData}
                className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
              >
                <RefreshCw size={15} />
                Refresh
              </button>

              <div className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white">
                <ShieldCheck size={15} />
                Admin Access
              </div>
            </div>
          </div>
        </div>

        {/* MESSAGES */}
        {error && (
          <div className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            <p>{error}</p>

            <button
              onClick={() => setError("")}
              className="shrink-0"
              aria-label="Close error"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {success && (
          <div className="mb-6 rounded-xl border border-[#087b62]/20 bg-[#e4f5ee] px-4 py-3 text-sm font-medium text-[#087b62]">
            {success}
          </div>
        )}

        {/* MAIN STATS */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Users"
            value={users.length.toString()}
            description="Registered accounts"
            icon={<Users size={21} />}
          />

          <StatCard
            title="Properties"
            value={
              loadingProperties
                ? "..."
                : properties.length.toString()
            }
            description="Listed properties"
            icon={<Building2 size={21} />}
          />

          <StatCard
            title="Verified Homes"
            value={verifiedProperties.toString()}
            description={`${pendingProperties} awaiting review`}
            icon={<CheckCircle2 size={21} />}
          />

          <StatCard
            title="Reports"
            value={communityReports.filter((report) => report.status === "open").length.toString()}
            description="Open community reports"
            icon={<FileWarning size={21} />}
          />
        </div>

        {/* ROLE STATS */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <RoleCard
            title="Tenants"
            value={tenantCount}
            icon={<User size={19} />}
          />

          <RoleCard
            title="Agents"
            value={agentCount}
            icon={<Building2 size={19} />}
          />

          <RoleCard
            title="Landlords"
            value={landlordCount}
            icon={<Home size={19} />}
          />

          <RoleCard
            title="Admins"
            value={adminCount}
            icon={<ShieldCheck size={19} />}
          />
        </div>

        {/* COMMUNITY OVERVIEW */}
        <section id="community-overview" className="mt-8 scroll-mt-36 rounded-3xl border border-[#dfe9e4] bg-white p-5 shadow-[0_10px_36px_rgba(16,47,70,0.05)] sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#087b62]">Community operations</p>
              <h2 className="mt-2 text-xl font-black tracking-tight">Community overview</h2>
              <p className="mt-1 text-sm text-[#71808a]">A quick view of the communities and chairman requests across SPATDEL.</p>
            </div>
            <button onClick={() => document.getElementById("chairman-applications")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="inline-flex items-center justify-center rounded-xl bg-[#102f46] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#174763]">Manage communities <ArrowLeft size={14} className="rotate-180" /></button>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl bg-[#f3f7f5] p-4"><p className="text-xs font-semibold text-[#71808a]">Total communities</p><p className="mt-2 text-3xl font-black tabular-nums text-[#102f46]">{communities.length}</p><p className="mt-1 text-xs text-[#71808a]">Created on the platform</p></div>
            <div className="rounded-2xl bg-[#eaf6ef] p-4"><p className="text-xs font-semibold text-[#087b62]">Active communities</p><p className="mt-2 text-3xl font-black tabular-nums text-[#087b62]">{communities.filter((community) => community.status === "active").length}</p><p className="mt-1 text-xs text-[#71808a]">Available to members</p></div>
            <div className="rounded-2xl bg-[#fff6e9] p-4"><p className="text-xs font-semibold text-[#a45b12]">Inactive / pending</p><p className="mt-2 text-3xl font-black tabular-nums text-[#a45b12]">{communities.filter((community) => community.status !== "active").length}</p><p className="mt-1 text-xs text-[#71808a]">Require admin attention</p></div>
            <div className="rounded-2xl bg-[#f2effb] p-4"><p className="text-xs font-semibold text-[#6851a5]">Pending chairman requests</p><p className="mt-2 text-3xl font-black tabular-nums text-[#6851a5]">{chairmanApplications.filter((application) => application.status === "pending").length}</p><p className="mt-1 text-xs text-[#71808a]">Awaiting review and assignment</p></div>
          </div>
          <div className="mt-5 border-t border-[#e8eeeb] pt-4">
            <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-extrabold text-[#102f46]">Active communities</h3><span className="text-xs text-[#71808a]">{communities.filter((community) => community.status === "active").length} active</span></div>
            {communities.filter((community) => community.status === "active").length === 0 ? (
              <div className="mt-3 flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#cbd9d1] bg-[#f8fbf9] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div><p className="text-sm font-bold text-[#102f46]">Your first community is waiting to be created.</p><p className="mt-1 text-xs leading-5 text-[#71808a]">Create Ijegun–Ikotun to begin setting up community membership, announcements and local activity.</p></div>
                <button onClick={() => document.getElementById("chairman-applications")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="shrink-0 rounded-xl border border-[#087b62]/25 bg-white px-4 py-2.5 text-xs font-bold text-[#087b62] transition hover:bg-[#eaf6ef]">Create first community</button>
              </div>
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {communities.filter((community) => community.status === "active").slice(0, 6).map((community) => (
                  <div key={community.id} className="flex min-w-0 items-start gap-3 rounded-xl border border-[#e5ece8] p-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#eaf6ef] text-[#087b62]"><Home size={17} /></span>
                    <div className="min-w-0"><p className="truncate text-sm font-bold text-[#102f46]">{community.name}</p><p className="mt-1 truncate text-xs text-[#71808a]">{[community.local_government, community.state, community.country].filter(Boolean).join(", ")}</p></div>
                    <span className="ml-auto shrink-0 rounded-full bg-[#eaf6ef] px-2 py-1 text-[10px] font-bold text-[#087b62]">Active</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* CHAIRMAN APPLICATIONS AND COMMUNITY SETUP */}
        <section id="chairman-applications" className="mt-8 scroll-mt-36 overflow-hidden rounded-3xl border border-[#dfe9e4] bg-white shadow-[0_10px_36px_rgba(16,47,70,0.05)]">
          <div className="border-b border-[#102f46]/10 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f5ee] text-[#087b62]"><ShieldCheck size={20} /></div>
              <div>
                <h2 className="text-xl font-black">Chairman Applications</h2>
                <p className="text-xs text-[#71808a]">Review requests, create communities, and assign approved chairmen.</p>
              </div>
            </div>
          </div>

          <div className="grid gap-5 p-5 lg:grid-cols-[0.9fr_1.1fr] sm:p-6">
            <form
              onSubmit={(event) => { event.preventDefault(); void createCommunity(); }}
              className="h-fit rounded-xl border border-[#102f46]/10 bg-[#f8f7f2] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-black text-[#102f46]">Create a community</h3>
                  <p className="mt-1 text-xs leading-5 text-[#71808a]">Add the community's identity, location and essential information before assigning a chairman.</p>
                </div>
                <span className="shrink-0 rounded-full bg-[#e4f5ee] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#087b62]">New community</span>
              </div>

              <div className="mt-5 space-y-4">
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#087b62]">Community details</p>
                  <label className="mb-1.5 block text-xs font-semibold text-[#344b58]">Community name <span className="text-red-500">*</span></label>
                  <input value={newCommunityName} onChange={(event) => setNewCommunityName(event.target.value)} placeholder="e.g. Ijegun–Ikotun" required className="w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#087b62]" />
                  <label className="mb-1.5 mt-3 block text-xs font-semibold text-[#344b58]">About this community</label>
                  <textarea value={newCommunityDescription} onChange={(event) => setNewCommunityDescription(event.target.value)} placeholder="A short description of the community..." rows={3} className="w-full resize-y rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#087b62]" />
                </div>

                <div className="border-t border-[#102f46]/10 pt-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#087b62]">Location</p>
                  <label className="mb-1.5 block text-xs font-semibold text-[#344b58]">Country <span className="text-red-500">*</span></label>
                  <input list="spatdel-admin-countries" value={newCommunityCountry} onChange={(event) => setNewCommunityCountry(event.target.value)} placeholder="Search or enter any country" required className="w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#087b62]" />
                  <datalist id="spatdel-admin-countries">{SPATDEL_COUNTRIES.map((country) => <option key={country} value={country} />)}</datalist>

                  <label className="mb-1.5 mt-3 block text-xs font-semibold text-[#344b58]">State / region <span className="text-red-500">*</span></label>
                  <input list="spatdel-admin-regions" value={newCommunityState} onChange={(event) => setNewCommunityState(event.target.value)} placeholder="Search or enter state / region" required className="w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#087b62]" />
                  <datalist id="spatdel-admin-regions">{newCommunityRegions.map((region) => <option key={region} value={region} />)}</datalist>

                  <label className="mb-1.5 mt-3 block text-xs font-semibold text-[#344b58]">Local government / district <span className="text-red-500">*</span></label>
                  <input list="spatdel-admin-lga-options" value={newCommunityLga} onChange={(event) => setNewCommunityLga(event.target.value)} placeholder="Choose or enter district / county / LGA" required className="w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#087b62]" />
                  <datalist id="spatdel-admin-lga-options">{[...new Set(chairmanApplications.filter((application) => normalizeCommunityLocation(application.country) === normalizeCommunityLocation(newCommunityCountry) && normalizeCommunityLocation(application.state) === normalizeCommunityLocation(newCommunityState)).map((application) => application.local_government.trim()).filter(Boolean))].map((lga) => <option key={lga} value={lga} />)}</datalist>

                  <label className="mb-1.5 mt-3 block text-xs font-semibold text-[#344b58]">Full address <span className="font-normal text-[#71808a]">(optional)</span></label>
                  <input value={newCommunityAddress} onChange={(event) => setNewCommunityAddress(event.target.value)} placeholder="Street, landmark or area" className="w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#087b62]" />
                </div>

                <div className="border-t border-[#102f46]/10 pt-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#087b62]">Additional information</p>
                  <label className="mb-1.5 block text-xs font-semibold text-[#344b58]">Contact phone <span className="font-normal text-[#71808a]">(optional)</span></label>
                  <input type="tel" value={newCommunityPhone} onChange={(event) => setNewCommunityPhone(event.target.value)} placeholder="Community contact number" className="w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#087b62]" />
                  <label className="mb-1.5 mt-3 block text-xs font-semibold text-[#344b58]">Community rules <span className="font-normal text-[#71808a]">(optional)</span></label>
                  <textarea value={newCommunityRules} onChange={(event) => setNewCommunityRules(event.target.value)} placeholder="Add guidelines residents should follow..." rows={3} className="w-full resize-y rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#087b62]" />
                  <label className="mb-1.5 mt-3 block text-xs font-semibold text-[#344b58]">Visibility</label>
                  <select value={newCommunityStatus} onChange={(event) => setNewCommunityStatus(event.target.value as "active" | "inactive")} className="w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#087b62]">
                    <option value="active">Active — visible to members</option>
                    <option value="inactive">Inactive — hidden from members</option>
                  </select>
                  <p className="mt-1.5 text-[11px] leading-4 text-[#71808a]">You can change this setting later from the community management list.</p>
                </div>

                <button type="submit" disabled={creatingCommunity} className="w-full rounded-lg bg-[#102f46] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#174763] disabled:opacity-50">
                  {creatingCommunity ? "Creating..." : "Create community"}
                </button>
              </div>
              <div className="mt-4 border-t border-[#102f46]/10 pt-3">
                <p className="text-xs font-bold text-[#102f46]">{communities.length} communities available</p>
                {communities.length === 0 ? (
                  <p className="mt-2 text-xs text-[#71808a]">No communities created yet.</p>
                ) : (
                  <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                    {communities.map((community) => (
                      <div key={community.id} className="flex items-start justify-between gap-3 rounded-lg border border-[#102f46]/10 bg-white p-2.5">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#102f46]">{community.name}</p>
                          <p className="mt-1 text-[11px] leading-4 text-[#71808a]">{community.local_government || "Area not set"}, {community.state || "Region not set"}, {community.country || "Country not set"}</p>
                          <span className={"mt-1 inline-flex rounded-full px-2 py-1 text-[10px] font-bold uppercase " + (community.status === "active" ? "bg-[#e4f5ee] text-[#087b62]" : community.status === "pending" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600")}>{community.status}</span>
                        </div>
                        <div className="flex shrink-0 flex-col gap-1.5">
                          <button type="button" onClick={() => void toggleCommunityStatus(community)} disabled={updatingCommunityId === community.id || deletingCommunityId === community.id} className={"rounded-lg px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50 " + (community.status === "active" ? "border border-amber-200 text-amber-800 hover:bg-amber-50" : "border border-[#087b62]/25 text-[#087b62] hover:bg-[#e4f5ee]")}>
                            {updatingCommunityId === community.id ? "Saving..." : community.status === "active" ? "Deactivate" : "Activate"}
                          </button>
                          <button type="button" onClick={() => void deleteCommunity(community)} disabled={deletingCommunityId === community.id || updatingCommunityId === community.id} className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50" aria-label={"Delete " + community.name}>
                            <Trash2 size={12} /> {deletingCommunityId === community.id ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </form>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-black">Applications</h3>
                <span className="rounded-full bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-700">
                  {chairmanApplications.filter((application) => application.status === "pending").length} pending
                </span>
              </div>
              {loadingChairmanApplications ? (
                <p className="py-8 text-center text-sm text-[#71808a]">Loading chairman applications...</p>
              ) : chairmanApplications.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#102f46]/15 p-8 text-center">
                  <Users className="mx-auto text-[#087b62]" size={26} />
                  <p className="mt-3 font-bold">No chairman applications yet.</p>
                  <p className="mt-1 text-sm text-[#71808a]">Applications submitted by active community members will appear here.</p>
                </div>
              ) : chairmanApplications.map((application) => (
                <article key={application.id} className="rounded-xl border border-[#102f46]/10 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${application.status === "pending" ? "bg-orange-50 text-orange-700" : application.status === "approved" ? "bg-[#e4f5ee] text-[#087b62]" : "bg-red-50 text-red-700"}`}>{application.status}</span>
                    <span className="text-xs text-[#71808a]">{formatDate(application.created_at)}</span>
                  </div>
                  <p className="mt-3 font-bold">{application.applicant_name || "SPATDEL member"}</p>
                  {application.applicant_email && <p className="text-xs text-[#71808a]">{application.applicant_email}</p>}
                  <p className="mt-2 text-sm">Requested community: <strong>{application.community_name}</strong></p>
                  <p className="text-sm text-[#71808a]">{application.local_government}, {application.state}, {application.country}</p>
                  {application.phone && <p className="mt-1 text-xs text-[#71808a]">Phone: {application.phone}</p>}
                  {application.reason && <div className="mt-3 rounded-lg bg-[#f8f7f2] p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-[#087b62]">Why they want to serve</p><p className="mt-1 text-sm leading-5">{application.reason}</p></div>}
                  {application.leadership_experience && <div className="mt-2 rounded-lg border border-[#102f46]/10 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-[#087b62]">Leadership experience</p><p className="mt-1 text-sm leading-5">{application.leadership_experience}</p></div>}
                  {application.improvement_plan && <div className="mt-2 rounded-lg border border-[#102f46]/10 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-[#087b62]">Community improvement plan</p><p className="mt-1 text-sm leading-5">{application.improvement_plan}</p></div>}
                  {application.review_note && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Admin note: {application.review_note}</p>}
                  {application.status === "pending" && (
                    <div className="mt-4 space-y-3">
                      <label className="block text-xs font-bold text-[#71808a]">
                        Assign community
                        <select value={selectedCommunityByApplication[application.id] || ""} onChange={(event) => setSelectedCommunityByApplication((current) => ({ ...current, [application.id]: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm font-medium text-[#102f46] outline-none focus:border-[#087b62]">
                          <option value="">Select a community</option>
                          {communities.filter((community) => application.community_id ? community.id === application.community_id && community.status === "active" : communityMatchesApplication(community, application)).map((community) => (
                            <option key={community.id} value={community.id}>{community.name} · {community.local_government || ""}{community.state ? `, ${community.state}` : ""}{community.country ? `, ${community.country}` : ""}</option>
                          ))}
                        </select>
                      </label>
                      {communities.filter((community) => application.community_id ? community.id === application.community_id && community.status === "active" : communityMatchesApplication(community, application)).length === 0 && (
                        <div className="rounded-lg bg-amber-50 p-3"><p className="text-xs leading-5 text-amber-800">No active community matches this chairman's submitted location. Copy their location into the community form below.</p><button type="button" onClick={() => useChairmanApplicationLocation(application)} className="mt-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">Use this chairman's location</button></div>
                      )}
                      <label className="block text-xs font-bold text-[#71808a]">
                        Optional note to applicant
                        <textarea value={reviewNoteByApplication[application.id] || ""} onChange={(event) => setReviewNoteByApplication((current) => ({ ...current, [application.id]: event.target.value }))} rows={2} placeholder="Add feedback or a reason if you reject this application..." className="mt-1.5 w-full resize-y rounded-lg border border-[#102f46]/15 bg-white px-3 py-2.5 text-sm font-normal text-[#102f46] outline-none focus:border-[#087b62]" />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => void reviewChairmanApplication(application, "approved")} disabled={reviewingApplicationId === application.id || communities.filter((community) => application.community_id ? community.id === application.community_id && community.status === "active" : communityMatchesApplication(community, application)).length === 0} className="rounded-lg bg-[#087b62] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#06644f] disabled:opacity-50">
                          {reviewingApplicationId === application.id ? "Saving..." : "Approve & assign"}
                        </button>
                        <button type="button" onClick={() => void reviewChairmanApplication(application, "rejected")} disabled={reviewingApplicationId === application.id} className="rounded-lg border border-red-200 px-4 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50">
                          Reject
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CHAIRMAN ASSIGNMENTS AND MEMBERSHIP */}
        <section id="community-people" className="mt-8 scroll-mt-36 overflow-hidden rounded-3xl border border-[#dfe9e4] bg-white shadow-[0_10px_36px_rgba(16,47,70,0.05)]">
          <div className="border-b border-[#102f46]/10 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f5ee] text-[#087b62]"><Users size={20} /></div>
              <div><h2 className="text-xl font-black">Chairmen & community members</h2><p className="text-xs text-[#71808a]">Assign community leaders and monitor or update membership status.</p></div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-[#f3f7f5] p-3"><p className="text-xs text-[#71808a]">Chairman assignments</p><p className="mt-1 text-2xl font-black">{chairmanAssignments.length}</p></div>
              <div className="rounded-xl bg-[#eaf6ef] p-3"><p className="text-xs text-[#087b62]">Active memberships</p><p className="mt-1 text-2xl font-black text-[#087b62]">{communityMemberships.filter((item) => item.status === "active").length}</p></div>
              <div className="rounded-xl bg-[#fff6e9] p-3"><p className="text-xs text-[#a45b12]">Pending memberships</p><p className="mt-1 text-2xl font-black text-[#a45b12]">{communityMemberships.filter((item) => item.status === "pending").length}</p></div>
            </div>
          </div>
          <div className="space-y-4 p-5 sm:p-6">
            {communities.length === 0 ? <div className="rounded-xl border border-dashed border-[#102f46]/15 p-8 text-center text-sm text-[#71808a]">Create a community first. Its chairman assignments and memberships will appear here.</div> : communities.map((community) => {
              const assignments = chairmanAssignments.filter((item) => item.community_id === community.id);
              const memberships = communityMemberships.filter((item) => item.community_id === community.id);
              return <article key={community.id} className="rounded-2xl border border-[#dfe9e4] p-4 sm:p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div><div className="flex flex-wrap items-center gap-2"><h3 className="font-black text-[#102f46]">{community.name}</h3><span className="rounded-full bg-[#f3f7f5] px-2.5 py-1 text-[10px] font-bold uppercase text-[#61736e]">{community.status}</span></div><p className="mt-1 text-xs text-[#71808a]">{[community.local_government, community.state, community.country].filter(Boolean).join(", ")}</p></div>
                  <div className="text-xs text-[#71808a]">{memberships.length} member{memberships.length === 1 ? "" : "s"} · {assignments.length} chairman{assignments.length === 1 ? "" : "s"}</div>
                </div>
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl bg-[#f8fbf9] p-3">
                    <h4 className="text-xs font-extrabold uppercase tracking-wide text-[#087b62]">Assigned chairmen</h4>
                    {assignments.length ? <div className="mt-3 space-y-2">{assignments.map((assignment) => <div key={assignment.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#e1ebe5] bg-white p-2.5"><div className="min-w-0"><p className="truncate text-sm font-bold">{assignment.chairman_name}</p>{assignment.chairman_email && <p className="truncate text-xs text-[#71808a]">{assignment.chairman_email}</p>}</div><button type="button" onClick={() => void removeChairmanAssignment(assignment)} className="shrink-0 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-50">Remove</button></div>)}</div> : <p className="mt-2 text-xs text-[#71808a]">No chairman assigned yet.</p>}
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row"><select value={selectedChairmanByCommunity[community.id] || ""} onChange={(event) => setSelectedChairmanByCommunity((current) => ({ ...current, [community.id]: event.target.value }))} className="min-w-0 flex-1 rounded-lg border border-[#102f46]/15 bg-white px-3 py-2 text-xs outline-none focus:border-[#087b62]"><option value="">Choose a chairman</option>{users.filter((item) => item.role === "chairman" && !assignments.some((assignment) => assignment.chairman_id === item.id)).map((item) => <option key={item.id} value={item.id}>{item.full_name || item.email || "Chairman"}</option>)}</select><button type="button" onClick={() => void assignChairman(community)} disabled={!selectedChairmanByCommunity[community.id] || assigningChairmanCommunityId === community.id} className="rounded-lg bg-[#087b62] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{assigningChairmanCommunityId === community.id ? "Assigning..." : "Assign chairman"}</button></div>
                    {users.every((item) => item.role !== "chairman") && <p className="mt-2 text-[11px] text-[#9a6a22]">No users currently have the chairman role. Approve an application or update a member's role first.</p>}
                  </div>
                  <div className="rounded-xl bg-[#f8fbf9] p-3">
                    <div className="flex items-center justify-between gap-2"><h4 className="text-xs font-extrabold uppercase tracking-wide text-[#087b62]">Membership</h4><span className="text-[11px] text-[#71808a]">{memberships.filter((item) => item.status === "active").length} active</span></div>
                    {memberships.length ? <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">{memberships.map((membership) => <div key={membership.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#e1ebe5] bg-white p-2.5"><div className="min-w-0"><p className="truncate text-sm font-bold">{membership.member_name}</p><p className="truncate text-xs text-[#71808a]">{membership.member_email || formatDate(membership.joined_at)}</p><span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${membership.status === "active" ? "bg-[#e4f5ee] text-[#087b62]" : membership.status === "pending" ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700"}`}>{membership.status}</span></div><button type="button" onClick={() => void updateMembershipStatus(membership, membership.status === "active" ? "suspended" : "active")} disabled={updatingMembershipId === membership.id} className="shrink-0 rounded-lg border border-[#102f46]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#102f46] hover:bg-[#f3f7f5] disabled:opacity-50">{updatingMembershipId === membership.id ? "Saving..." : membership.status === "active" ? "Suspend" : membership.status === "pending" ? "Approve member" : "Reactivate"}</button></div>)}</div> : <p className="mt-2 text-xs text-[#71808a]">No members have joined this community yet.</p>}
                  </div>
                </div>
              </article>;
            })}
          </div>
        </section>

        {/* COMMUNITY MODERATION */}
        <section id="community-moderation" className="mt-8 scroll-mt-36 overflow-hidden rounded-3xl border border-[#dfe9e4] bg-white shadow-[0_10px_36px_rgba(16,47,70,0.05)]">
          <div className="flex flex-col justify-between gap-3 border-b border-[#102f46]/10 p-5 sm:flex-row sm:items-center sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fff0e8] text-[#c34b12]"><FileWarning size={20} /></div>
              <div>
                <h2 className="text-xl font-black">Community Moderation</h2>
                <p className="text-xs text-[#71808a]">Review member reports from Community Pulse.</p>
              </div>
            </div>
            <div className="rounded-full bg-[#e4f5ee] px-3 py-1.5 text-xs font-bold text-[#087b62]">
              {communityReports.filter((report) => report.status === "open").length} open reports
            </div>
          </div>
          <div className="space-y-3 p-4 sm:p-6">
            {loadingReports ? (
              <p className="py-8 text-center text-sm text-[#71808a]">Loading community reports...</p>
            ) : communityReports.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#102f46]/15 p-8 text-center">
                <ShieldCheck className="mx-auto text-[#087b62]" size={28} />
                <p className="mt-3 font-bold">No community reports yet.</p>
                <p className="mt-1 text-sm text-[#71808a]">Reports submitted by members will appear here.</p>
              </div>
            ) : communityReports.map((report) => (
              <article key={report.id} className="rounded-xl border border-[#102f46]/10 p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#f8f7f2] px-2.5 py-1 text-[11px] font-bold uppercase text-[#102f46]">{report.target_type}</span>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${report.status === "open" ? "bg-orange-50 text-orange-700" : "bg-[#e4f5ee] text-[#087b62]"}`}>{report.status === "open" ? "Needs review" : "Reviewed"}</span>
                      <span className="text-xs text-[#71808a]">{formatDate(report.created_at)}</span>
                    </div>
                    <p className="mt-3 text-sm font-bold">Reported by {report.reporter_name || "SPATDEL member"}</p>
                    <p className="mt-2 text-sm leading-6 text-[#71808a]">Reason: {report.reason}</p>
                    <div className="mt-3 rounded-lg bg-[#f8f7f2] p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-[#71808a]">Reported content</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm">{report.target_content}</p>
                    </div>
                  </div>
                  {report.status === "open" && (
                    <button
                      onClick={() => void resolveCommunityReport(report.id)}
                      disabled={resolvingReportId === report.id}
                      className="shrink-0 rounded-lg bg-[#087b62] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#06644f] disabled:opacity-50"
                    >
                      {resolvingReportId === report.id ? "Saving..." : "Mark reviewed"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* USER MANAGEMENT */}
        <section
          id="user-management"
          className="mt-8 scroll-mt-6 overflow-hidden rounded-2xl border border-[#102f46]/10 bg-white shadow-sm"
        >
          <div className="border-b border-[#102f46]/10 p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f5ee] text-[#087b62]">
                    <Users size={20} />
                  </div>

                  <div>
                    <h2 className="text-xl font-black">
                      User Management
                    </h2>

                    <p className="text-xs text-[#71808a]">
                      Manage SPATDEL accounts and roles.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative">
                  <Search
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#71808a]"
                  />

                  <input
                    type="text"
                    value={search}
                    onChange={(e) =>
                      setSearch(e.target.value)
                    }
                    placeholder="Search users..."
                    className="w-full rounded-lg border border-[#102f46]/10 bg-[#f8f7f2] py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-[#087b62] sm:w-[230px]"
                  />
                </div>

                <select
                  value={roleFilter}
                  onChange={(e) =>
                    setRoleFilter(
                      e.target.value as
                        | "all"
                        | UserRole
                    )
                  }
                  className="rounded-lg border border-[#102f46]/10 bg-[#f8f7f2] px-3 py-2.5 text-sm font-medium outline-none focus:border-[#087b62]"
                >
                  <option value="all">All roles</option>
                  <option value="tenant">Tenants</option>
                  <option value="agent">Agents</option>
                  <option value="landlord">
                    Landlords
                  </option>
                  <option value="chairman">Chairmen</option>
                  <option value="admin">Admins</option>
                </select>
              </div>
            </div>
          </div>

          {loadingUsers ? (
            <div className="flex min-h-[200px] items-center justify-center">
              <div className="text-center">
                <div className="mx-auto h-7 w-7 animate-spin rounded-full border-4 border-[#102f46]/20 border-t-[#087b62]" />

                <p className="mt-3 text-sm text-[#71808a]">
                  Loading users...
                </p>
              </div>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center px-5 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f8f7f2] text-[#71808a]">
                <Users size={22} />
              </div>

              <h3 className="mt-4 font-bold">
                No users found
              </h3>

              <p className="mt-1 text-sm text-[#71808a]">
                Try changing your search or role filter.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#102f46]/10 bg-[#f8f7f2] text-left">
                    <th className="px-5 py-3 text-xs font-bold uppercase tracking-wide text-[#71808a]">
                      User
                    </th>

                    <th className="px-5 py-3 text-xs font-bold uppercase tracking-wide text-[#71808a]">
                      Role
                    </th>

                    <th className="px-5 py-3 text-xs font-bold uppercase tracking-wide text-[#71808a]">
                      Joined
                    </th>

                    <th className="px-5 py-3 text-right text-xs font-bold uppercase tracking-wide text-[#71808a]">
                      Change Role
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredUsers.map((user) => (
                    <tr
                      key={user.id}
                      className="border-b border-[#102f46]/5 last:border-0 hover:bg-[#f8f7f2]/60"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#102f46] text-sm font-black text-white">
                            {getInitials(
                              user.full_name,
                              user.email
                            )}
                          </div>

                          <div>
                            <p className="text-sm font-bold">
                              {user.full_name ||
                                "Unnamed User"}
                            </p>

                            <p className="text-xs text-[#71808a]">
                              {user.email ||
                                "No email"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <RoleBadge role={user.role} />
                      </td>

                      <td className="px-5 py-4 text-sm text-[#71808a]">
                        {formatDate(user.created_at)}
                      </td>

                      <td className="px-5 py-4 text-right">
                        {user.id === profile.id ? (
                          <span className="text-xs font-bold text-[#71808a]">
                            Current account
                          </span>
                        ) : (
                          <select
                            value={user.role}
                            disabled={
                              updatingRoleId === user.id
                            }
                            onChange={(e) =>
                              changeUserRole(
                                user.id,
                                e.target
                                  .value as UserRole
                              )
                            }
                            className="rounded-lg border border-[#102f46]/10 bg-white px-3 py-2 text-xs font-bold outline-none transition focus:border-[#087b62] disabled:opacity-50"
                          >
                            <option value="tenant">
                              Tenant
                            </option>

                            <option value="agent">
                              Agent
                            </option>

                            <option value="landlord">
                              Landlord
                            </option>

                            <option value="chairman">
                              Chairman
                            </option>

                            <option value="admin">
                              Admin
                            </option>
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* PROPERTY MANAGEMENT */}
        <section
          id="property-management"
          className="mt-8 scroll-mt-6 overflow-hidden rounded-2xl border border-[#102f46]/10 bg-white shadow-sm"
        >
          <div className="border-b border-[#102f46]/10 p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f5ee] text-[#087b62]">
                    <Building2 size={20} />
                  </div>

                  <div>
                    <h2 className="text-xl font-black">
                      Property Management
                    </h2>

                    <p className="text-xs text-[#71808a]">
                      Review, verify and manage SPATDEL properties.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative">
                  <Search
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#71808a]"
                  />

                  <input
                    type="text"
                    value={propertySearch}
                    onChange={(e) =>
                      setPropertySearch(e.target.value)
                    }
                    placeholder="Search properties..."
                    className="w-full rounded-lg border border-[#102f46]/10 bg-[#f8f7f2] py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-[#087b62] sm:w-[230px]"
                  />
                </div>

                <select
                  value={propertyFilter}
                  onChange={(e) =>
                    setPropertyFilter(
                      e.target.value as
                        | "all"
                        | "verified"
                        | "pending"
                    )
                  }
                  className="rounded-lg border border-[#102f46]/10 bg-[#f8f7f2] px-3 py-2.5 text-sm font-medium outline-none focus:border-[#087b62]"
                >
                  <option value="all">
                    All properties
                  </option>

                  <option value="verified">
                    Verified
                  </option>

                  <option value="pending">
                    Pending
                  </option>
                </select>
              </div>
            </div>
          </div>

          {loadingProperties ? (
            <div className="flex min-h-[240px] items-center justify-center">
              <div className="text-center">
                <div className="mx-auto h-7 w-7 animate-spin rounded-full border-4 border-[#102f46]/20 border-t-[#087b62]" />

                <p className="mt-3 text-sm text-[#71808a]">
                  Loading properties...
                </p>
              </div>
            </div>
          ) : filteredProperties.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center px-5 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f8f7f2] text-[#71808a]">
                <Building2 size={22} />
              </div>

              <h3 className="mt-4 font-bold">
                No properties found
              </h3>

              <p className="mt-1 text-sm text-[#71808a]">
                Try changing your search or property filter.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px]">
                <thead>
                  <tr className="border-b border-[#102f46]/10 bg-[#f8f7f2] text-left">
                    <th className="px-5 py-3 text-xs font-bold uppercase tracking-wide text-[#71808a]">
                      Property
                    </th>

                    <th className="px-5 py-3 text-xs font-bold uppercase tracking-wide text-[#71808a]">
                      Location
                    </th>

                    <th className="px-5 py-3 text-xs font-bold uppercase tracking-wide text-[#71808a]">
                      Type
                    </th>

                    <th className="px-5 py-3 text-xs font-bold uppercase tracking-wide text-[#71808a]">
                      Status
                    </th>

                    <th className="px-5 py-3 text-right text-xs font-bold uppercase tracking-wide text-[#71808a]">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredProperties.map((property) => (
                    <tr
                      key={property.id}
                      className="border-b border-[#102f46]/5 last:border-0 hover:bg-[#f8f7f2]/60"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-[#f8f7f2]">
                            {property.image ? (
                              <img
                                src={property.image}
                                alt={property.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#71808a]">
                                <Building2 size={20} />
                              </div>
                            )}
                          </div>

                          <div>
                            <button
                              onClick={() =>
                                setSelectedProperty(
                                  property
                                )
                              }
                              className="text-left text-sm font-bold hover:text-[#087b62]"
                            >
                              {property.title}
                            </button>

                            <p className="mt-1 text-xs text-[#71808a]">
                              {property.price}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5 text-sm text-[#71808a]">
                          <MapPin size={14} />
                          <span>
                            {property.location ||
                              "Location not set"}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="text-sm text-[#71808a]">{property.type || "Property"}</div>
                        <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${property.listing_purpose === "sale" ? "bg-blue-50 text-blue-700" : "bg-emerald-50 text-emerald-700"}`}>
                          {property.listing_purpose === "sale" ? "For sale" : "For rent"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        {property.verified === true ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#087b62]/20 bg-[#e4f5ee] px-3 py-1 text-xs font-bold text-[#087b62]">
                            <CheckCircle2 size={13} />
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
                            <FileWarning size={13} />
                            Pending
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() =>
                              setSelectedProperty(
                                property
                              )
                            }
                            className="rounded-lg border border-[#102f46]/10 bg-white px-3 py-2 text-xs font-bold transition hover:border-[#087b62]/30 hover:text-[#087b62]"
                          >
                            View
                          </button>

                          <button
                            onClick={() => deleteProperty(property)}
                            disabled={updatingPropertyId === property.id}
                            title="Delete property"
                            aria-label={`Delete ${property.title}`}
                            className="rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 size={14} />
                          </button>

                          <button
                            onClick={() =>
                              togglePropertyVerification(
                                property
                              )}
                            disabled={
                              updatingPropertyId ===
                              property.id
                            }
                            className={`rounded-lg px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                              property.verified === true
                                ? "border border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100"
                                : "bg-[#087b62] text-white hover:bg-[#066b55]"
                            }`}
                          >
                            {updatingPropertyId ===
                            property.id
                              ? "Updating..."
                              : property.verified === true
                                ? "Unverify"
                                : "Verify"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t border-[#102f46]/10 bg-[#f8f7f2] px-5 py-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#71808a]">
              <span>
                Total:{" "}
                <strong className="text-[#102f46]">
                  {properties.length}
                </strong>
              </span>

              <span>
                Verified:{" "}
                <strong className="text-[#087b62]">
                  {verifiedProperties}
                </strong>
              </span>

              <span>
                Pending:{" "}
                <strong className="text-orange-600">
                  {pendingProperties}
                </strong>
              </span>
            </div>
          </div>
        </section>

        {/* ADMIN MODULES */}
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <AdminModule
            icon={<Users size={23} />}
            title="User Management"
            description="Manage tenants, agents and landlords."
            active
            onClick={scrollToUsers}
            actionText="Manage users →"
          />

          <AdminModule
            icon={<Building2 size={23} />}
            title="Property Management"
            description="Review and manage properties listed on SPATDEL."
            active
            onClick={scrollToProperties}
            actionText="Manage properties →"
          />

          <AdminModule
            icon={<ShieldCheck size={23} />}
            title="Verification"
            description="Review agents, landlords and property verification."
          />

          <AdminModule
            icon={<FileWarning size={23} />}
            title="Reports"
            description="Review reported users, properties and issues."
          />

          <AdminModule
            icon={<BarChart3 size={23} />}
            title="Analytics"
            description="Monitor SPATDEL activity and platform growth."
          />

          <AdminModule
            icon={<Home size={23} />}
            title="Community"
            description="Manage Community Pulse and platform activity."
          />
        </div>

        {/* NEXT SYSTEMS */}
        <div className="mt-8 overflow-hidden rounded-3xl bg-gradient-to-br from-[#102f46] to-[#087b62] p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#19e58f]">
                Next Systems
              </p>

              <h2 className="mt-2 text-2xl font-black">
                SPATDEL is being built module by module.
              </h2>

              <p className="mt-3 max-w-2xl text-sm leading-6 text-white/60">
                Tenant, Agent and Landlord dashboards will
                connect to this control center. The messaging
                system will later connect these roles directly.
              </p>
            </div>

            <div className="shrink-0 rounded-xl border border-white/10 bg-white/5 px-5 py-4">
              <p className="text-xs text-white/50">
                Current role
              </p>

              <p className="mt-1 font-bold text-[#19e58f]">
                ADMIN
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PROPERTY DETAILS MODAL */}
      {selectedProperty && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102f46]/60 p-4 backdrop-blur-sm"
          onClick={() => setSelectedProperty(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative">
              {selectedProperty.image ? (
                <img
                  src={selectedProperty.image}
                  alt={selectedProperty.title}
                  className="h-56 w-full object-cover sm:h-72"
                />
              ) : (
                <div className="flex h-56 items-center justify-center bg-[#f8f7f2] text-[#71808a]">
                  <Building2 size={40} />
                </div>
              )}

              <button
                onClick={() =>
                  setSelectedProperty(null)
                }
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#102f46] shadow-sm transition hover:bg-white"
                aria-label="Close property details"
              >
                <X size={18} />
              </button>

              <div className="absolute bottom-4 left-4">
                {selectedProperty.verified === true ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#e4f5ee] px-3 py-1.5 text-xs font-bold text-[#087b62] shadow-sm">
                    <CheckCircle2 size={14} />
                    Verified Property
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-700 shadow-sm">
                    <FileWarning size={14} />
                    Pending Verification
                  </span>
                )}
              </div>
            </div>

            <div className="p-5 sm:p-7">
              {Array.isArray(selectedProperty.images) && selectedProperty.images.filter(Boolean).length > 1 && (
                <div className="mb-6">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#71808a]">Submitted photos</p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {selectedProperty.images.filter(Boolean).map((photoUrl, index) => (
                      <a key={photoUrl + index} href={photoUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-[#dce3e7]">
                        <img src={photoUrl} alt={`Submitted property photo ${index + 1}`} className="h-28 w-full object-cover transition hover:scale-[1.02]" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex flex-col justify-between gap-3 sm:flex-row">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#087b62]">
                    {selectedProperty.listing_purpose === "sale" ? "For sale" : "For rent"} · {selectedProperty.type || "Property"}
                  </p>

                  <h2 className="mt-1 text-2xl font-black">
                    {selectedProperty.title}
                  </h2>

                  <div className="mt-2 flex items-center gap-1.5 text-sm text-[#71808a]">
                    <MapPin size={15} />
                    {selectedProperty.location ||
                      "Location not set"}
                  </div>
                </div>

                <p className="text-xl font-black text-[#087b62]">
                  {selectedProperty.price}
                </p>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <PropertyInfo
                  icon={<BedDouble size={17} />}
                  label="Beds"
                  value={String(
                    selectedProperty.beds
                  )}
                />

                <PropertyInfo
                  icon={<Bath size={17} />}
                  label="Baths"
                  value={String(
                    selectedProperty.baths
                  )}
                />

                <PropertyInfo
                  icon={<Ruler size={17} />}
                  label="Size"
                  value={selectedProperty.sqm}
                />

                <PropertyInfo
                  icon={<ShieldCheck size={17} />}
                  label="Status"
                  value={
                    selectedProperty.verified
                      ? "Verified"
                      : "Pending"
                  }
                />
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-[#f8f7f2] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#71808a]">
                    Flood
                  </p>

                  <p className="mt-1 font-bold">
                    {selectedProperty.flood ||
                      selectedProperty.flood_risk ||
                      "Not provided"}
                  </p>
                </div>

                <div className="rounded-xl bg-[#f8f7f2] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#71808a]">
                    Power
                  </p>

                  <p className="mt-1 font-bold">
                    {selectedProperty.power ||
                      selectedProperty.power_hours ||
                      "Not provided"}
                  </p>
                </div>
              </div>

              {selectedProperty.description && (
                <div className="mt-6">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#71808a]">
                    Description
                  </p>

                  <p className="mt-2 text-sm leading-6 text-[#71808a]">
                    {selectedProperty.description}
                  </p>
                </div>
              )}

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <button
                  onClick={() => deleteProperty(selectedProperty)}
                  disabled={updatingPropertyId === selectedProperty.id}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 size={16} />
                  Delete property
                </button>
                <button
                  onClick={() =>
                    togglePropertyVerification(
                      selectedProperty
                    )
                  }
                  disabled={
                    updatingPropertyId ===
                    selectedProperty.id
                  }
                  className={`flex-1 rounded-xl px-4 py-3 text-sm font-bold transition disabled:opacity-50 ${
                    selectedProperty.verified
                      ? "border border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100"
                      : "bg-[#087b62] text-white hover:bg-[#066b55]"
                  }`}
                >
                  {updatingPropertyId ===
                  selectedProperty.id
                    ? "Updating..."
                    : selectedProperty.verified
                      ? "Move Back To Pending"
                      : "Approve & Verify Property"}
                </button>

                <button
                  onClick={() =>
                    setSelectedProperty(null)
                  }
                  className="rounded-xl border border-[#102f46]/10 px-4 py-3 text-sm font-bold transition hover:bg-[#f8f7f2]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function StatCard({
  title,
  value,
  description,
  icon,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#dfe9e4] bg-white p-5 shadow-[0_8px_28px_rgba(16,47,70,0.045)] transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[#71808a]">
            {title}
          </p>

          <p className="mt-2 text-3xl font-black">
            {value}
          </p>

          <p className="mt-1 text-xs text-[#71808a]">
            {description}
          </p>
        </div>

        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4f5ee] text-[#087b62]">
          {icon}
        </div>
      </div>
    </div>
  );
}

function RoleCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 rounded-xl border border-[#102f46]/10 bg-white p-4">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#f8f7f2] text-[#087b62]">
        {icon}
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-[#71808a]">
          {title}
        </p>

        <p className="text-xl font-black">
          {value}
        </p>
      </div>
    </div>
  );
}

function RoleBadge({ role }: { role: UserRole }) {
  const styles = {
    tenant:
      "bg-blue-50 text-blue-700 border-blue-100",
    agent:
      "bg-orange-50 text-orange-700 border-orange-100",
    landlord:
      "bg-purple-50 text-purple-700 border-purple-100",
    chairman:
      "bg-amber-50 text-amber-700 border-amber-100",
    admin:
      "bg-[#e4f5ee] text-[#087b62] border-[#087b62]/20",
  };

  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-xs font-bold capitalize ${styles[role]}`}
    >
      {role}
    </span>
  );
}

function AdminModule({
  icon,
  title,
  description,
  active = false,
  onClick,
  actionText,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  active?: boolean;
  onClick?: () => void;
  actionText?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`group rounded-2xl border bg-white p-6 text-left shadow-sm transition ${
        onClick
          ? "hover:-translate-y-0.5 hover:shadow-md"
          : "cursor-default"
      } ${
        active
          ? "border-[#087b62]/30"
          : "border-[#102f46]/10"
      }`}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e4f5ee] text-[#087b62] transition group-hover:bg-[#087b62] group-hover:text-white">
        {icon}
      </div>

      <h3 className="mt-5 text-lg font-black">
        {title}
      </h3>

      <p className="mt-2 text-sm leading-6 text-[#71808a]">
        {description}
      </p>

      <div className="mt-5 text-xs font-bold text-[#087b62]">
        {actionText ||
          (active
            ? "Manage users →"
            : "Coming next →")}
      </div>
    </button>
  );
}

function PropertyInfo({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-[#102f46]/10 bg-[#f8f7f2] p-3">
      <div className="flex items-center gap-2 text-[#087b62]">
        {icon}
        <span className="text-xs font-bold">
          {label}
        </span>
      </div>

      <p className="mt-1 text-sm font-black text-[#102f46]">
        {value}
      </p>
    </div>
  );
}

function getInitials(
  name: string | null,
  email: string | null
) {
  if (name?.trim()) {
    const parts = name.trim().split(/\s+/);

    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }

    return parts[0].slice(0, 2).toUpperCase();
  }

  if (email?.trim()) {
    return email.slice(0, 2).toUpperCase();
  }

  return "US";
}

function formatDate(date: string | null | undefined) {
  if (!date) {
    return "—";
  }

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return "—";
  }

  return parsed.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}