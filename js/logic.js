export const PROTECTED_MEMBER_FIELDS = ["id", "role", "hasAccess", "username", "password"];

export const EDUCATION_LEVELS = [
  { id: "primary", label: "Class 5 (Primary)", rank: 1 },
  { id: "class_9", label: "Class 9", rank: 2 },
  { id: "matric_ssc", label: "Class 10 / Matric", rank: 3 },
  { id: "class_11", label: "Class 11 (1st Year)", rank: 4 },
  { id: "inter_hsc", label: "Class 12 / Intermediate", rank: 5 },
  { id: "bachelors", label: "Bachelor's (BS / BA / BSc / BBA / BE)", rank: 6 },
  { id: "masters", label: "Master's (MS / MA / MSc / MBA)", rank: 7 }
];

export const REQUIRED_DOCS_BY_STAGE = {
  primary: [
    "Five Class Pass Certificate",
    "School Leaving Certificate",
    "Character Certificate"
  ],
  class_9: [
    "9th Marksheet",
    "9th Result"
  ],
  matric_ssc: [
    "10th Marksheet",
    "10th Pass Certificate",
    "School Leaving Certificate",
    "Character Certificate"
  ],
  class_11: [
    "11th Marksheet",
    "11th Result"
  ],
  inter_hsc: [
    "12th Marksheet",
    "12th Pass Certificate",
    "College / School Leaving Certificate"
  ],
  bachelors: [
    "Bachelor's Admission Letter",
    "Current Semester Enrollment / Slip"
  ],
  masters: [
    "Master's Admission Letter",
    "Current Semester Enrollment / Slip",
    "Master's Provisional / Degree Certificate"
  ]
};

export const ADULT_18_PLUS_DOCS = [
  {
    stageId: "adult_18_plus",
    stageLabel: "18+ Identity & Civil Records",
    title: "CNIC Card (Front Side)"
  },
  {
    stageId: "adult_18_plus",
    stageLabel: "18+ Identity & Civil Records",
    title: "CNIC Card (Back Side)"
  },
  {
    stageId: "adult_18_plus",
    stageLabel: "18+ Identity & Civil Records",
    title: "Domicile Certificate"
  },
  {
    stageId: "adult_18_plus",
    stageLabel: "18+ Identity & Civil Records",
    title: "PRC (Form-C)"
  },
  {
    stageId: "adult_18_plus",
    stageLabel: "18+ Identity & Civil Records",
    title: "FRC (Family Registration Certificate)"
  }
];

// --- Auth, Registration & Roles ---
export function findMemberByCredentials(members = [], { username = "", password = "" }) {
  const cleanUsername = String(username).trim().toLowerCase();
  const rawPassword = String(password);

  if (!cleanUsername || !rawPassword) return null;

  return (
    members.find((m) => {
      const memberUsername = String(m.username || "").trim().toLowerCase();
      const memberPassword = String(m.password || "");
      return memberUsername === cleanUsername && memberPassword === rawPassword;
    }) || null
  );
}

export function isUsernameTaken(members = [], username = "") {
  const cleanUsername = String(username).trim().toLowerCase();
  return members.some((m) => String(m.username || "").trim().toLowerCase() === cleanUsername);
}

export function validateRegistrationPayload({ name = "", username = "", password = "", relation = "" }) {
  const cleanName = String(name).trim();
  const cleanUsername = String(username).trim().toLowerCase();
  const cleanPassword = String(password);
  const cleanRelation = String(relation).trim();

  if (!cleanName) {
    return { ok: false, error: "Name is required." };
  }
  if (!cleanUsername || cleanUsername.length < 3) {
    return { ok: false, error: "Username must be at least 3 characters." };
  }
  if (!cleanPassword || cleanPassword.length < 4) {
    return { ok: false, error: "Password must be at least 4 characters." };
  }
  if (!cleanRelation) {
    return { ok: false, error: "Relationship with Admin Atif is required." };
  }

  return {
    ok: true,
    data: {
      name: cleanName,
      username: cleanUsername,
      password: cleanPassword,
      relation: cleanRelation
    }
  };
}

export function canLogin(user) {
  return Boolean(user && user.role && user.hasAccess === true);
}

export function canGrantAccess(currentUser) {
  return Boolean(currentUser && currentUser.role === "admin");
}

export function canRemoveMember(currentUser, targetMember) {
  if (!currentUser || currentUser.role !== "admin" || !targetMember) return false;
  if (targetMember.id === currentUser.id) return false;
  return true;
}

// --- Profile Editing ---
export function canEditProfile(currentUser, targetMemberId) {
  if (!currentUser || !currentUser.hasAccess) return false;
  if (currentUser.role === "admin") return true;
  if (currentUser.id === targetMemberId) return true;
  return Boolean(currentUser.canEditOtherProfiles);
}

export function filterAllowedProfileUpdates(currentUser, targetMemberId, updates = {}) {
  if (!canEditProfile(currentUser, targetMemberId)) {
    return {};
  }

  if (currentUser.role === "admin") {
    return { ...updates };
  }

  const safeUpdates = {};
  for (const [key, value] of Object.entries(updates)) {
    if (!PROTECTED_MEMBER_FIELDS.includes(key)) {
      safeUpdates[key] = value;
    }
  }
  return safeUpdates;
}

// --- Documents & Permissions ---
export function canViewDocument(currentUser, doc) {
  return Boolean(currentUser && currentUser.hasAccess === true && doc);
}

export function canDownloadDocument(currentUser, doc) {
  return canViewDocument(currentUser, doc);
}

export function canModifyDocument(currentUser, doc) {
  if (!currentUser || !currentUser.hasAccess || !doc) return false;
  if (currentUser.role === "admin") return true;

  if (doc.ownerMemberId === currentUser.id) {
    return currentUser.canEditOwnDocs !== false;
  }

  return Boolean(currentUser.canEditOtherDocs);
}

export function getDocumentActions(currentUser, doc) {
  if (!canViewDocument(currentUser, doc)) {
    return [];
  }

  const actions = ["view", "download"];
  if (canModifyDocument(currentUser, doc)) {
    actions.push("update", "delete");
  }
  return actions;
}

// --- Education & Semester History ---
function getOrdinalSuffix(num) {
  const n = Number(num);
  if (n % 100 >= 11 && n % 100 <= 13) return "th";
  if (n % 10 === 1) return "st";
  if (n % 10 === 2) return "nd";
  if (n % 10 === 3) return "rd";
  return "th";
}

export function getCompletedSemesterRequirements(currentSemester) {
  const semNum = Number(currentSemester);
  if (!Number.isInteger(semNum) || semNum <= 1) {
    return [];
  }

  const completedSemesters = [];
  for (let s = 1; s < semNum; s += 1) {
    const ord = `${s}${getOrdinalSuffix(s)}`;
    completedSemesters.push({
      semesterNumber: s,
      label: `Semester ${s} (${ord} Semester)`,
      documentTitle: `${ord} Semester Marksheet`,
      requiredFields: ["result", "startDate", "endDate"]
    });
  }
  return completedSemesters;
}

export function getRequiredDocumentsForMember(educationLevelId, options = {}) {
  const selectedLevel = EDUCATION_LEVELS.find((lvl) => lvl.id === educationLevelId);
  if (!selectedLevel) return [];

  const eligibleStages = EDUCATION_LEVELS
    .filter((lvl) => lvl.rank <= selectedLevel.rank)
    .sort((a, b) => a.rank - b.rank);

  const baseDocs = eligibleStages.flatMap((stage) =>
    (REQUIRED_DOCS_BY_STAGE[stage.id] || []).map((docTitle) => ({
      stageId: stage.id,
      stageLabel: stage.label,
      title: docTitle
    }))
  );

  const is18Plus = Boolean(options.is18Plus ?? options.hasCnic);
  const adultDocs = is18Plus ? ADULT_18_PLUS_DOCS.map((doc) => ({ ...doc })) : [];

  const isDegreeStage = selectedLevel.id === "bachelors" || selectedLevel.id === "masters";
  const isStudying = Boolean(options.isCurrentlyStudying);
  const currentSemester = Number(options.currentSemester);

  if (isDegreeStage) {
    if (isStudying && Number.isInteger(currentSemester) && currentSemester > 1) {
      const prevSemDocs = getCompletedSemesterRequirements(currentSemester).map((sem) => ({
        stageId: selectedLevel.id,
        stageLabel: `${selectedLevel.label} — Current Semester ${currentSemester}`,
        title: sem.documentTitle
      }));
      return [...adultDocs, ...baseDocs, ...prevSemDocs];
    }

    if (!isStudying) {
      const degreeTitle =
        selectedLevel.id === "bachelors"
          ? "Bachelor's Final Transcript / Degree"
          : "Master's Final Transcript / Degree";
      return [
        ...adultDocs,
        ...baseDocs,
        {
          stageId: selectedLevel.id,
          stageLabel: selectedLevel.label,
          title: degreeTitle
        }
      ];
    }
  }

  return [...adultDocs, ...baseDocs];
}

// --- Gallery & Announcements ---
export function canViewGallery(currentUser) {
  return Boolean(currentUser && currentUser.hasAccess === true);
}

export function canManageGallery(currentUser) {
  return Boolean(currentUser && currentUser.role === "admin");
}

export function canPostAnnouncement(currentUser) {
  return Boolean(currentUser && currentUser.role === "admin" && currentUser.hasAccess === true);
}
