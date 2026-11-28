import {
  loadInitialData,
  getState,
  saveState,
  syncStateToCloud,
  deleteCloudRow,
  uploadFileToCloud,
  resetToSample
} from "./storage.js";
import {
  canLogin,
  canGrantAccess,
  canRemoveMember,
  findMemberByCredentials,
  isUsernameTaken,
  validateRegistrationPayload,
  filterAllowedProfileUpdates,
  canModifyDocument,
  getDocumentActions,
  getRequiredDocumentsForMember,
  getCompletedSemesterRequirements,
  canViewGallery,
  canManageGallery,
  canPostAnnouncement
} from "./logic.js";

const DEFAULT_ADMIN_MEMBER = {
  id: "u1",
  name: "Atif",
  username: "rasoolatif090@gmail.com",
  password: "45206@Atif",
  role: "admin",
  hasAccess: true,
  canEditOwnDocs: true,
  canEditOtherProfiles: false,
  canEditOtherDocs: false,
  avatarUrl: "",
  educationLevel: "masters",
  hasCnic: true,
  isCurrentlyStudying: false,
  currentSemester: null,
  profile: {
    relation: "Admin",
    phone: "",
    bio: ""
  }
};

let appState = null;

function ensureState() {
  if (!appState) {
    appState = getState();
  }
  return appState;
}

export async function initApp() {
  const loaded = await loadInitialData();
  const hasAdmin = loaded.members.some((m) => m.role === "admin");
  if (!hasAdmin) {
    loaded.members.unshift({ ...DEFAULT_ADMIN_MEMBER, profile: { ...DEFAULT_ADMIN_MEMBER.profile } });
    saveState(loaded);
  }
  appState = loaded;
  return appState;
}

export function getCurrentUser() {
  const state = ensureState();
  if (!state.currentUserId) return null;
  return state.members.find((m) => m.id === state.currentUserId) || null;
}

export function loginAsMember(memberId) {
  const state = ensureState();
  const member = state.members.find((m) => m.id === memberId);
  if (!member || !canLogin(member)) {
    return { ok: false, error: "Access denied: member is not pre-approved or lacks access." };
  }

  state.currentUserId = member.id;
  appState = saveState(state);
  return { ok: true, user: member };
}

export function loginWithUsernamePassword({ username, password }) {
  const state = ensureState();
  const cleanUsername = String(username || "").trim().toLowerCase();
  const cleanPassword = String(password || "").trim();

  let member = state.members.find(
    (m) =>
      String(m.username || "").trim().toLowerCase() === cleanUsername &&
      String(m.password || "").trim() === cleanPassword
  );

  if (!member) {
    member = findMemberByCredentials(state.members, {
      username: cleanUsername,
      password: cleanPassword
    });
  }

  if (!member) {
    return {
      ok: false,
      error: "Invalid username or password."
    };
  }

  if (!canLogin(member)) {
    return {
      ok: false,
      error: "Account pending approval. Admin must grant access first."
    };
  }

  state.currentUserId = member.id;
  appState = saveState(state);
  return { ok: true, user: member };
}

export async function registerFamilyMember(payload) {
  const freshState = await initApp();
  const check = validateRegistrationPayload(payload);
  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  const { name, username, password, relation } = check.data;

  if (isUsernameTaken(freshState.members, username)) {
    return { ok: false, error: "This username is already taken. Choose another one." };
  }

  const newMember = {
    id: `m_${Date.now()}`,
    name,
    username,
    password,
    role: "member",
    hasAccess: false,
    canEditOwnDocs: true,
    canEditOtherProfiles: false,
    canEditOtherDocs: false,
    avatarUrl: "",
    educationLevel: "primary",
    hasCnic: false,
    isCurrentlyStudying: false,
    currentSemester: null,
    profile: {
      relation,
      phone: "",
      bio: ""
    }
  };

  freshState.members.push(newMember);
  appState = saveState(freshState);

  const syncRes = await syncStateToCloud(freshState);
  if (!syncRes?.ok) {
    return {
      ok: false,
      error: `Cloud sync failed: ${syncRes?.error || "Could not save to Supabase."}`
    };
  }

  return {
    ok: true,
    status: "pending",
    message: "Registered successfully! Waiting for Admin access approval before login."
  };
}

export function logoutMember() {
  const state = ensureState();
  state.currentUserId = null;
  appState = saveState(state);
}

export async function grantMemberAccess(targetMemberId, hasAccess = true, canEditOwnDocs = null) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  if (!canGrantAccess(currentUser)) {
    return { ok: false, error: "Only admin can grant or change member access." };
  }

  const target = state.members.find((m) => m.id === targetMemberId);
  if (!target) {
    return { ok: false, error: "Member not found." };
  }

  target.hasAccess = Boolean(hasAccess);
  if (typeof canEditOwnDocs === "boolean") {
    target.canEditOwnDocs = canEditOwnDocs;
  }

  appState = saveState(state);
  const syncRes = await syncStateToCloud(state);
  if (!syncRes?.ok) {
    return { ok: false, error: syncRes?.error || "Failed to sync access update." };
  }
  return { ok: true, member: target };
}

export async function setOtherProfileEditAccess(targetMemberId, allow = false) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  if (!canGrantAccess(currentUser)) {
    return { ok: false, error: "Only admin can update member permissions." };
  }

  const target = state.members.find((m) => m.id === targetMemberId);
  if (!target) {
    return { ok: false, error: "Member not found." };
  }

  target.canEditOtherProfiles = Boolean(allow);
  appState = saveState(state);
  await syncStateToCloud(state);
  return { ok: true, member: target };
}

export async function setOtherDocsEditAccess(targetMemberId, allow = false) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  if (!canGrantAccess(currentUser)) {
    return { ok: false, error: "Only admin can update member permissions." };
  }

  const target = state.members.find((m) => m.id === targetMemberId);
  if (!target) {
    return { ok: false, error: "Member not found." };
  }

  target.canEditOtherDocs = Boolean(allow);
  appState = saveState(state);
  await syncStateToCloud(state);
  return { ok: true, member: target };
}

export async function removeMember(targetMemberId) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  const target = state.members.find((m) => m.id === targetMemberId);

  if (!canRemoveMember(currentUser, target)) {
    return { ok: false, error: "You cannot remove this member." };
  }

  state.members = state.members.filter((m) => m.id !== targetMemberId);
  state.documents = state.documents.filter((d) => d.ownerMemberId !== targetMemberId);
  if (state.currentUserId === targetMemberId) {
    state.currentUserId = null;
  }
  appState = saveState(state);
  await deleteCloudRow("members", targetMemberId);
  return { ok: true };
}

export async function updateMemberProfile(targetMemberId, updates = {}) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  const target = state.members.find((m) => m.id === targetMemberId);
  if (!target) {
    return { ok: false, error: "Member not found." };
  }

  const allowedUpdates = filterAllowedProfileUpdates(currentUser, targetMemberId, updates);
  if (Object.keys(allowedUpdates).length === 0) {
    return { ok: false, error: "You do not have permission to update these fields." };
  }

  if (allowedUpdates.profile && typeof allowedUpdates.profile === "object") {
    target.profile = {
      ...target.profile,
      relation: allowedUpdates.profile.relation ?? target.profile?.relation ?? "",
      phone: allowedUpdates.profile.phone ?? target.profile?.phone ?? "",
      bio: allowedUpdates.profile.bio ?? target.profile?.bio ?? ""
    };
    delete allowedUpdates.profile;
  }

  Object.assign(target, allowedUpdates);
  appState = saveState(state);
  await syncStateToCloud(state);
  return { ok: true, member: target };
}

export function getMemberEducationPlan(memberId) {
  const state = ensureState();
  const member = state.members.find((m) => m.id === memberId);
  if (!member || member.role === "admin") return null;

  const requiredDocuments = getRequiredDocumentsForMember(member.educationLevel);
  const completedSemesters = member.isCurrentlyStudying
    ? getCompletedSemesterRequirements(member.currentSemester)
    : [];

  return {
    memberId: member.id,
    educationLevel: member.educationLevel,
    hasCnic: Boolean(member.hasCnic),
    isCurrentlyStudying: Boolean(member.isCurrentlyStudying),
    currentSemester: member.currentSemester || null,
    requiredDocuments,
    completedSemesters
  };
}

export async function uploadMemberDocument({
  ownerMemberId,
  stageId,
  title,
  fileName = "",
  fileDataUrl = ""
}) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  if (!currentUser || !currentUser.hasAccess) {
    return { ok: false, error: "Access denied." };
  }

  const targetOwnerId = ownerMemberId || currentUser.id;
  if (currentUser.role !== "admin" && targetOwnerId !== currentUser.id) {
    return { ok: false, error: "You can only upload documents for your own account." };
  }

  const cleanTitle = String(title || "").trim();
  const cleanStageId = String(stageId || "general").trim();
  if (!cleanTitle) {
    return { ok: false, error: "Document title is required." };
  }

  const existingIndex = state.documents.findIndex(
    (d) =>
      d.ownerMemberId === targetOwnerId &&
      d.stageId === cleanStageId &&
      d.title === cleanTitle
  );

  const docRecord = {
    id:
      existingIndex >= 0
        ? state.documents[existingIndex].id
        : `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ownerMemberId: targetOwnerId,
    stageId: cleanStageId,
    title: cleanTitle,
    fileName: fileName || `${cleanTitle}.file`,
    fileDataUrl: fileDataUrl || "",
    uploadedAt: new Date().toLocaleDateString()
  };

  if (existingIndex >= 0) {
    state.documents[existingIndex] = docRecord;
  } else {
    state.documents.push(docRecord);
  }

  appState = saveState(state);
  await syncStateToCloud(state);
  return { ok: true, document: docRecord };
}

export async function updateDocumentFile(docId, { fileName = "", fileDataUrl = "" }) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  const doc = state.documents.find((d) => d.id === docId);

  if (!doc || !canModifyDocument(currentUser, doc)) {
    return { ok: false, error: "You do not have permission to update this document." };
  }

  if (fileName) doc.fileName = fileName;
  if (typeof fileDataUrl === "string") doc.fileDataUrl = fileDataUrl;
  doc.updatedAt = new Date().toLocaleDateString();

  appState = saveState(state);
  await syncStateToCloud(state);
  return { ok: true, document: doc };
}

export async function deleteDocumentById(docId) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  const doc = state.documents.find((d) => d.id === docId);

  if (!doc || !canModifyDocument(currentUser, doc)) {
    return { ok: false, error: "You do not have permission to delete this document." };
  }

  state.documents = state.documents.filter((d) => d.id !== docId);
  appState = saveState(state);
  await deleteCloudRow("documents", docId);
  return { ok: true };
}

export function getDocumentsForTab(stageId = "all", ownerMemberId = null) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  let docs = state.documents;

  if (ownerMemberId) {
    docs = docs.filter((doc) => doc.ownerMemberId === ownerMemberId);
  }

  if (stageId !== "all") {
    docs = docs.filter((doc) => doc.stageId === stageId);
  }

  return docs.map((doc) => ({
    ...doc,
    actions: getDocumentActions(currentUser, doc)
  }));
}

export async function addAnnouncement({ title = "", message = "" }) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  if (!canPostAnnouncement(currentUser)) {
    return { ok: false, error: "Only admin can post announcements." };
  }

  const cleanTitle = String(title).trim();
  const cleanMessage = String(message).trim();
  if (!cleanMessage) {
    return { ok: false, error: "Announcement message is required." };
  }

  const item = {
    id: `ann_${Date.now()}`,
    title: cleanTitle || "Family Announcement",
    message: cleanMessage,
    authorName: currentUser.name,
    date: new Date().toLocaleDateString(),
    createdAt: new Date().toLocaleString()
  };

  state.announcements.unshift(item);
  appState = saveState(state);
  await syncStateToCloud(state);
  return { ok: true, announcement: item };
}

export function getAnnouncements() {
  const state = ensureState();
  return Array.isArray(state.announcements) ? state.announcements : [];
}

export async function addGalleryPost({ title = "", fileUrl = "" }) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  if (!canManageGallery(currentUser)) {
    return { ok: false, error: "Only admin can upload gallery photos." };
  }

  const cleanFileUrl = String(fileUrl || "").trim();
  if (!cleanFileUrl) {
    return { ok: false, error: "Please select a photo to upload." };
  }

  const cleanCaption = String(title || "").trim() || "Family memory";
  const post = {
    id: `gal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: cleanCaption,
    fileUrl: cleanFileUrl,
    authorName: currentUser.name || "Atif",
    date: new Date().toLocaleDateString()
  };

  state.gallery.unshift(post);
  appState = saveState(state);
  await syncStateToCloud(state);
  return { ok: true, post };
}

export async function deleteGalleryPost(postId) {
  const state = ensureState();
  const currentUser = getCurrentUser();
  if (!canManageGallery(currentUser)) {
    return { ok: false, error: "Only admin can delete gallery photos." };
  }

  state.gallery = state.gallery.filter((item) => item.id !== postId);
  appState = saveState(state);
  await deleteCloudRow("gallery", postId);
  return { ok: true };
}

export function getGalleryView() {
  const state = ensureState();
  const currentUser = getCurrentUser();
  if (!canViewGallery(currentUser)) {
    return { allowed: false, canManage: false, items: [] };
  }

  return {
    allowed: true,
    canManage: canManageGallery(currentUser),
    items: state.gallery
  };
}

export { getState, resetToSample, uploadFileToCloud };
