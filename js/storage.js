import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://cnoydcnapbpxkxvpcmek.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_bYtRhbQCg26zyySQjw0ELQ_jKpylRko";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const SESSION_KEY = "family_web_session_v1";
const CACHE_KEY = "family_web_cache_v1";

const DEFAULT_STATE = {
  currentUserId: null,
  members: [],
  documents: [],
  gallery: [],
  announcements: []
};

function normalizeState(raw = {}) {
  return {
    currentUserId: raw.currentUserId ?? null,
    members: Array.isArray(raw.members) ? raw.members : [],
    documents: Array.isArray(raw.documents) ? raw.documents : [],
    gallery: Array.isArray(raw.gallery) ? raw.gallery : [],
    announcements: Array.isArray(raw.announcements) ? raw.announcements : []
  };
}

export function getSavedUserId() {
  try {
    return localStorage.getItem(SESSION_KEY) || null;
  } catch {
    return null;
  }
}

export function setSavedUserId(userId) {
  try {
    if (userId) {
      localStorage.setItem(SESSION_KEY, userId);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch (err) {
    console.warn("Failed to save session:", err);
  }
}

function mapMemberFromDb(row) {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    password: row.password,
    role: row.role,
    hasAccess: Boolean(row.has_access),
    canEditOwnDocs: row.can_edit_own_docs !== false,
    canEditOtherProfiles: Boolean(row.can_edit_other_profiles),
    canEditOtherDocs: Boolean(row.can_edit_other_docs),
    avatarUrl: row.avatar_url || "",
    educationLevel: row.education_level || "primary",
    hasCnic: Boolean(row.has_cnic),
    isCurrentlyStudying: Boolean(row.is_currently_studying),
    currentSemester: row.current_semester ?? null,
    profile: {
      relation: row.profile?.relation || "",
      phone: row.profile?.phone || "",
      bio: row.profile?.bio || ""
    }
  };
}

function mapMemberToDb(m) {
  return {
    id: m.id,
    name: m.name,
    username: m.username,
    password: m.password,
    role: m.role || "member",
    has_access: Boolean(m.hasAccess),
    can_edit_own_docs: m.canEditOwnDocs !== false,
    can_edit_other_profiles: Boolean(m.canEditOtherProfiles),
    can_edit_other_docs: Boolean(m.canEditOtherDocs),
    avatar_url: m.avatarUrl || "",
    education_level: m.educationLevel || "primary",
    has_cnic: Boolean(m.hasCnic),
    is_currently_studying: Boolean(m.isCurrentlyStudying),
    current_semester: m.currentSemester ?? null,
    profile: {
      relation: m.profile?.relation || "",
      phone: m.profile?.phone || "",
      bio: m.profile?.bio || ""
    }
  };
}

function mapDocFromDb(row) {
  return {
    id: row.id,
    ownerMemberId: row.owner_member_id,
    stageId: row.stage_id,
    title: row.title,
    fileName: row.file_name || "",
    fileDataUrl: row.file_url || "",
    uploadedAt: row.uploaded_at || "",
    updatedAt: row.updated_at || ""
  };
}

function mapDocToDb(d) {
  return {
    id: d.id,
    owner_member_id: d.ownerMemberId,
    stage_id: d.stageId || "general",
    title: d.title,
    file_name: d.fileName || "",
    file_url: d.fileDataUrl || "",
    uploaded_at: d.uploadedAt || "",
    updated_at: d.updatedAt || ""
  };
}

function mapGalleryFromDb(row) {
  return {
    id: row.id,
    title: row.title || "Family memory",
    fileUrl: row.file_url || "",
    authorName: row.author_name || "Atif",
    date: row.date || ""
  };
}

function mapGalleryToDb(g) {
  return {
    id: g.id,
    title: g.title || "Family memory",
    file_url: g.fileUrl || "",
    author_name: g.authorName || "Atif",
    date: g.date || ""
  };
}

function mapAnnouncementFromDb(row) {
  return {
    id: row.id,
    title: row.title || "Family Announcement",
    message: row.message || "",
    authorName: row.author_name || "Atif",
    date: row.date || "",
    createdAt: row.created_at || ""
  };
}

function mapAnnouncementToDb(a) {
  return {
    id: a.id,
    title: a.title || "Family Announcement",
    message: a.message || "",
    author_name: a.authorName || "Atif",
    date: a.date || "",
    created_at: a.createdAt || ""
  };
}

export async function loadInitialData() {
  const currentUserId = getSavedUserId();

  try {
    const [membersRes, docsRes, galleryRes, annRes] = await Promise.all([
      supabase.from("members").select("*"),
      supabase.from("documents").select("*"),
      supabase.from("gallery").select("*"),
      supabase.from("announcements").select("*")
    ]);

    if (membersRes.error || docsRes.error || galleryRes.error || annRes.error) {
      throw new Error("Failed to fetch data from Supabase");
    }

    const cloudState = normalizeState({
      currentUserId,
      members: (membersRes.data || []).map(mapMemberFromDb),
      documents: (docsRes.data || []).map(mapDocFromDb),
      gallery: (galleryRes.data || []).map(mapGalleryFromDb),
      announcements: (annRes.data || []).map(mapAnnouncementFromDb)
    });

    localStorage.setItem(CACHE_KEY, JSON.stringify(cloudState));
    return cloudState;
  } catch (err) {
    console.warn("Using local cache fallback:", err);
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        return normalizeState({ ...JSON.parse(cached), currentUserId });
      }
    } catch {}
    return normalizeState({ ...DEFAULT_STATE, currentUserId });
  }
}

export function getState() {
  const currentUserId = getSavedUserId();
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      return normalizeState({ ...JSON.parse(cached), currentUserId });
    }
  } catch {}
  return normalizeState({ ...DEFAULT_STATE, currentUserId });
}

export function saveState(nextState) {
  const normalized = normalizeState(nextState);
  setSavedUserId(normalized.currentUserId);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(normalized));
  } catch (err) {
    console.warn("Failed to cache state:", err);
  }
  return normalized;
}

export async function syncStateToCloud(state) {
  const normalized = normalizeState(state);
  saveState(normalized);

  const results = await Promise.all([
    normalized.members.length
      ? supabase.from("members").upsert(normalized.members.map(mapMemberToDb), { onConflict: "id" })
      : Promise.resolve({ error: null }),
    normalized.documents.length
      ? supabase.from("documents").upsert(normalized.documents.map(mapDocToDb), { onConflict: "id" })
      : Promise.resolve({ error: null }),
    normalized.gallery.length
      ? supabase.from("gallery").upsert(normalized.gallery.map(mapGalleryToDb), { onConflict: "id" })
      : Promise.resolve({ error: null }),
    normalized.announcements.length
      ? supabase.from("announcements").upsert(normalized.announcements.map(mapAnnouncementToDb), { onConflict: "id" })
      : Promise.resolve({ error: null })
  ]);

  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.warn("Cloud sync warning:", failed.error.message);
    return { ok: false, error: failed.error.message };
  }

  return { ok: true };
}

export async function deleteCloudRow(table, id) {
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) {
    console.warn(`Failed deleting ${id} from ${table}:`, error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function uploadFileToCloud(file, folder = "documents") {
  if (!file) return "";
  const safeName = `${folder}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const { error } = await supabase.storage
    .from("family-files")
    .upload(safeName, file, { upsert: true });

  if (error) {
    throw new Error(error.message);
  }

  const { data } = supabase.storage.from("family-files").getPublicUrl(safeName);
  return data.publicUrl;
}

export async function resetToSample() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(CACHE_KEY);
  return await loadInitialData();
}
