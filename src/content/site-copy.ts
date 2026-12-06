/**
 * Editorial copy for the presentation layer.
 *
 * Verified competition facts (dates, limits, tasks, contact) live in `competition.ts` and
 * `resources.ts`. This file holds the connecting prose and the FAQ. Every sentence here
 * restates a fact from the official page (https://cdc2026.ieeecss.org/students/student-competition)
 * or is generic framing that makes no claim about the dataset, metrics, or results.
 * Organizers can edit wording here without touching components.
 */

export const navigation = [
  { label: "Overview", href: "/#overview" },
  { label: "Challenge", href: "/challenge" },
  { label: "Resources", href: "/resources" },
  { label: "Gallery", href: "/gallery" },
  { label: "Leaderboard", href: "/leaderboard" },
] as const;

export const overviewCopy = {
  eyebrow: "Overview",
  heading: "From locating fish to modeling how they move",
  progression:
    "The challenge is a progression. Detection finds each fish in a frame. Tracking links those detections over time so that every fish keeps its identity. Prediction uses the observed movement to estimate where fish will be next.",
  framing:
    "Fish move in groups, overlap, and change appearance as they turn. Following individuals through video is therefore a harder problem than finding them in a single frame, and each stage builds on the one before it.",
} as const;

/** Extra presentation text for each task. Core definitions come from `tasks` in competition.ts. */
export const taskCopy = {
  detection: {
    question: "Where is each fish?",
    next: "Detections give tracking something to link from one frame to the next.",
    diagramLabel: "Illustrative diagram: five fish in one frame, each marked with a dashed bounding box labeled fish",
  },
  tracking: {
    question: "Which fish is which, frame to frame?",
    next: "Tracked identities become the observed trajectories that prediction extends.",
    diagramLabel: "Illustrative diagram: three fish followed across four time steps, each keeping its color and ID label",
  },
  prediction: {
    question: "Where will each fish be next?",
    next: "The final stage: from where fish are, to which is which, to where they are going.",
    diagramLabel: "Illustrative diagram: an observed path of six solid positions continues as ten hollow predicted positions",
  },
} as const;

export const datasetCopy = {
  eyebrow: "Dataset and evaluation",
  heading: "What teams work with, and how results are judged",
  lead: "Teams receive annotated training data and are evaluated on video they have not seen. The three tasks are scored separately.",
  facts: [
    {
      id: "training-overview",
      title: "Annotated training video",
      body: "Registered teams receive underwater training video with ground-truth information to support development.",
    },
    {
      id: "unseen-video",
      title: "Previously unseen video",
      body: "Evaluation uses video sequences that are not part of the training data.",
    },
    {
      id: "separate-evaluation",
      title: "Three separate evaluations",
      body: "Detection, tracking, and prediction are each assessed separately.",
    },
  ],
} as const;

export const galleryCopy = {
  eyebrow: "Gallery",
  heading: "Underwater imagery",
  previewLead: "Underwater photographs from the gallery.",
  illustrativeNotice:
    "Photographs marked illustrative show underwater environments and are credited to their sources.",
} as const;

export const timelineCopy = {
  eyebrow: "Timeline",
  heading: "Key dates",
  lead: "Dates as announced by the organizers. The status label reflects today's date.",
} as const;

export const leaderboardCopy = {
  eyebrow: "Leaderboard",
  heading: "Results by task",
  previewLead: "Each task will be ranked on its own once the organizers publish official results.",
  emptyHeading: "Official results are not yet available",
  emptyBody:
    "No scores, team names, or rankings have been published. Entries will appear here only after the organizers approve them.",
  pageContext:
    "Detection, tracking, and prediction are evaluated separately, so each task has its own leaderboard. Metric names, scoring direction, and publication status will follow the organizers' technical specifications, which have not been released publicly.",
  columns: ["Rank", "Team", "Method", "Metrics"],
} as const;

export const organizersCopy = {
  eyebrow: "Organizers",
  heading: "Organizing collaborators",
  lead: "The competition is organized in collaboration with these University of Hawaiʻi units.",
} as const;

/** Display titles for resource records on /resources. Falls back to the record's own title. */
export const resourceHeadings: Readonly<Record<string, { eyebrow: string; title: string }>> = {
  "official-competition": { eyebrow: "Official information", title: "Challenge information and rules" },
  "technical-reference": { eyebrow: "Public reference", title: "Fish-tracking COCO tools" },
  "competition-contact": { eyebrow: "Contact", title: "Contact the organizers" },
};

export const availabilityLabels = {
  public: "Public",
  "registered-teams": "Registered teams",
  unavailable: "Not available",
} as const;

export const faq = [
  {
    id: "what-is-the-challenge",
    question: "What is the challenge?",
    answer:
      "Student teams work with underwater video to locate fish (detection), follow individual fish across frames (tracking), and predict where fish will move next (prediction).",
  },
  {
    id: "how-far-ahead",
    question: "How far ahead does prediction look?",
    answer: "Teams predict fish positions for up to 10 future frames.",
  },
  {
    id: "how-evaluated",
    question: "How are entries evaluated?",
    answer:
      "The organizers evaluate detection, tracking, and prediction separately on previously unseen video. Metric definitions and scoring formulas have not been published on this site.",
  },
  {
    id: "team-size",
    question: "How large can a team be?",
    answer:
      "Up to six teams can participate. Each team may include up to six students and one team leader.",
  },
  {
    id: "registration",
    question: "What is the registration deadline?",
    answer:
      "The registration deadline is October 15, 2026. The organizers note that registration could close earlier if all six team slots were filled. Check the official page for current status.",
  },
  {
    id: "training-information",
    question: "How do registered teams get competition information?",
    answer: "Registered teams can contact the organizers with questions about their materials and instructions.",
  },
  {
    id: "submit",
    question: "Can I submit results here?",
    answer: "The organizers provide participation instructions to registered teams. Any local portal shown here is a synthetic demonstration.",
  },
  {
    id: "questions",
    question: "Who do I ask about something not covered here?",
    answer: "Email the organizers using the contact address on this page.",
  },
] as const;
