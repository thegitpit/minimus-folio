export const PRODUCT_PROFILE = "product";
export const SUPPORT_PROFILE = "support";
export const REFERENCE_PROFILE = "reference";
export const SUPPORT_CONFIDENCE = Object.freeze([
  ["work-in-progress", "Work in progress"],
  ["not-validated", "Not validated"],
  ["validated", "Validated"],
  ["archived", "Archived"],
]);
const CONFIDENCE_IDS = new Set(SUPPORT_CONFIDENCE.map(([id]) => id));
const PARTS = ["Issue", "Environment", "Resolution", "Cause"];

export const confidenceLabel = (id) => SUPPORT_CONFIDENCE.find(([value]) => value === id)?.[1] || "Work in progress";

export const normalizeProfile = (value) => (
  value === SUPPORT_PROFILE ? SUPPORT_PROFILE
    : value === REFERENCE_PROFILE ? REFERENCE_PROFILE
      : PRODUCT_PROFILE
);

export const normalizeConfidence = (value) => (CONFIDENCE_IDS.has(value) ? value : "work-in-progress");

export const profileAllowsPublish = (profile, confidence) => (
  normalizeProfile(profile) !== SUPPORT_PROFILE || normalizeConfidence(confidence) === "validated"
);

export const supportProfileLabel = (confidence) => `Support profile · ${confidenceLabel(confidence)}`;

export const profileLabel = (record) => {
  if (record?.profile === SUPPORT_PROFILE) return supportProfileLabel(record.confidence);
  if (record?.profile === REFERENCE_PROFILE) return "Reference profile";
  return "";
};

const text = (value) => ({ type: "text", text: value });

export const supportDocument = (sections = {}) => ({
  type: "doc",
  content: PARTS.flatMap((part) => {
    const body = String(sections[part.toLowerCase()] || "").trim();
    return [
      { type: "heading", attrs: { level: 2 }, content: [text(part)] },
      { type: "paragraph", content: body ? [text(body)] : [] },
    ];
  }),
});

export const sectionBody = (document, part) => {
  const content = Array.isArray(document?.content) ? document.content : [];
  const start = content.findIndex((node) => node?.type === "heading" && node.content?.map((item) => item.text || "").join("").trim().toLowerCase() === part.toLowerCase());
  if (start < 0) return "";
  const chunks = [];
  for (let index = start + 1; index < content.length; index += 1) {
    const node = content[index];
    if (node?.type === "heading") break;
    const value = (node?.content || []).map((item) => item.text || "").join("").trim();
    if (value) chunks.push(value);
  }
  return chunks.join(" ").replace(/\s+/gu, " ").trim();
};

export const profileFields = (profile, confidence) => {
  if (profile === REFERENCE_PROFILE) return { profile: REFERENCE_PROFILE };
  if (profile === PRODUCT_PROFILE) return { profile: PRODUCT_PROFILE };
  if (profile === SUPPORT_PROFILE) return { profile: SUPPORT_PROFILE, confidence: normalizeConfidence(confidence) };
  return {};
};

const KNOWN_JOBS = new Set(["lesson", "how-to", "reference", "explanation", "faq", "limits", "troubleshooting"]);

const jobFrom = (value) => {
  const text = String(value || "").trim().toLowerCase();
  if (text === "tutorial") return "lesson";
  if (text === "support") return "troubleshooting";
  return KNOWN_JOBS.has(text) ? text : "";
};

// explanation has no profile of its own. Reference is the closest profile
// Article Health already runs, and that profile does not apply task checks.
const profileFrom = (value) => {
  const text = String(value || "").trim().toLowerCase();
  if (text === "support" || text === "troubleshooting") return SUPPORT_PROFILE;
  if (text === "reference" || text === "explanation") return REFERENCE_PROFILE;
  return PRODUCT_PROFILE;
};

// A file that names neither a profile nor a job returns no profile, so the
// profile a writer chose in Writer stays on a re-imported article.
export const intakeIdentity = (profileValue = "", jobValue = "") => {
  if (!String(profileValue || "").trim() && !String(jobValue || "").trim()) return { profile: "", job: "" };
  const job = jobFrom(jobValue) || jobFrom(profileValue);
  const profile = profileFrom(profileValue || job);
  return profile === SUPPORT_PROFILE
    ? { profile, job, confidence: "work-in-progress" }
    : { profile, job };
};
