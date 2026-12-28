import { workflowEntries } from "../scripts/documentation-health.js";

const oldExpiry = "A share link stops working after 6 hours.";
const recovery = "Deleted projects stay in the trash for 30 days.";
const oldRecovery = "Deleted projects stay in the trash for 14 days.";

// Independent of the portable demo's real sample-center directory.
export const sampleCenter = () => {
  const entries = workflowEntries({ version: 1, entries: [
    { id: "expiry", kind: "limit", articles: ["share", "limits"],
      statement: "A share link stops working after 4 hours.", replaces: [oldExpiry] },
    { id: "recovery", kind: "limit", articles: ["restore"], statement: recovery, replaces: [oldRecovery] },
    { id: "invite", kind: "default", articles: ["invite"], statement: "Invitations expire after 7 days." },
  ] });
  const articles = [
    {
      id: "share", title: "Share a project",
      intro: "Send a temporary link to someone outside your workspace.",
      question: "How do I share a project?",
      steps: "Open the project and choose Share. Select Copy link and send it to your guest.",
      fact: oldExpiry, next: "What happens when the link expires?",
      answer: "Your guest can request a fresh link. You can also revoke access from the Share menu.",
    },
    {
      id: "limits", title: "Account limits",
      intro: "Check the limits that apply when you share a project.",
      question: "How long do links last?",
      steps: "Each guest link has its own expiration time. Creating another link leaves the original timer unchanged.",
      fact: oldExpiry, next: "Can I renew a link?",
      answer: "Create a new link from the project and send it to your guest.",
    },
    {
      id: "restore", title: "Restore a project", intro: "Recover deleted work from the trash.",
      question: "Where are deleted projects?", steps: "Choose Trash in the sidebar. Select your project.",
      fact: oldRecovery, draftFact: recovery, next: "How do I restore a project?",
      answer: "Select Restore. The project returns to your workspace.",
    },
    {
      id: "invite", title: "Invite a teammate", intro: "Add someone to your workspace by email.",
      question: "How do I invite someone?", steps: "Open Members, choose Invite and enter their email address.",
      fact: "An invitation lasts one week.", next: "Can I resend an invitation?",
      answer: "Choose the pending invitation and select Resend.",
    },
    {
      id: "export", title: "Export a report", intro: "Download a copy of your report for use in a spreadsheet.",
      question: "How do I download a report?", steps: "Open Reports and choose Export. Select the date range and download the file.",
      fact: "Reports download as CSV files.", next: "Where can I open it?",
      answer: "Open the file in a spreadsheet application.",
    },
  ];
  return { entries, articles };
};

export const sampleDocument = (guide, fact = guide.fact) => {
  const paragraph = (text) => ({ type: "paragraph", content: [{ type: "text", text }] });
  const heading = (text) => ({ ...paragraph(text), type: "heading", attrs: { level: 2 } });
  return { type: "doc", content: [
    paragraph(guide.intro), heading(guide.question), paragraph(guide.steps),
    paragraph(fact), heading(guide.next), paragraph(guide.answer),
  ] };
};
