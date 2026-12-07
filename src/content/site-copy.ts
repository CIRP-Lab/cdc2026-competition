/**
 * Editorial copy for the presentation layer.
 *
 * Verified competition facts (dates, limits, tasks, contact) live in `competition.ts` and
 * `resources.ts`. This file holds the connecting prose and the FAQ. Every sentence here
 * restates a fact from the official pages
 * (https://cdc2026.ieeecss.org/students/student-competition and https://cdc2026.ieeecss.org/)
 * or is generic framing that makes no claim about the dataset, metrics, or results.
 * Organizers can edit wording here without touching components.
 */

export const navigation = [
  { label: "Overview", href: "/" },
  { label: "Challenge", href: "/challenge" },
  { label: "Resources", href: "/resources" },
  { label: "Leaderboard", href: "/leaderboard" },
] as const;

export const heroCopy = {
  eyebrow: "IEEE CDC 2026 Student Competition",
} as const;

export const aboutConferenceCopy = {
  eyebrow: "The conference",
  heading: "About IEEE CDC",
  body: [
    "The IEEE Conference on Decision and Control is a scientific and engineering conference on the theory and practice of systems and control. It brings together researchers and practitioners in automatic control to present new results and discuss applications.",
    "The student competition is part of the 65th conference, organized and sponsored by IEEE and the IEEE Control Systems Society.",
  ],
} as const;

export const overviewCopy = {
  eyebrow: "The challenge",
  heading: "From locating fish to modeling how they move",
  progression:
    "The challenge is a progression. Detection finds each fish in a frame. Tracking links those detections over time so that every fish keeps its identity. Prediction uses the observed movement to estimate where fish will be next.",
  framing:
    "No background in fish biology or species identification is required. Fish are treated as individual objects, and the focus is on following them over time and predicting where they go.",
} as const;

/** Presentation text for each task. Core definitions come from `tasks` in competition.ts. */
export const taskCopy = {
  detection: {
    question: "Where is each fish?",
    next: "Detections give tracking something to link from one frame to the next.",
    input: "Individual frames from underwater video.",
    output: "The location of every visible fish in each frame, for example as a bounding box.",
    objective: "Find each fish reliably, treating every fish as an individual object regardless of species.",
    diagramLabel: "Illustrative diagram: five fish in one frame, each marked with a dashed bounding box labeled fish",
  },
  tracking: {
    question: "Which fish is which, frame to frame?",
    next: "Tracked identities become the observed trajectories that prediction extends.",
    input: "Detections from successive frames.",
    output: "A consistent identity for each fish across the frames in which it appears.",
    objective: "Maintain each fish's identity as it moves through the scene.",
    diagramLabel: "Illustrative diagram: three fish followed across four time steps, each keeping its color and ID label",
  },
  prediction: {
    question: "Where will each fish be next?",
    next: "The final stage: from where fish are, to which is which, to where they are going.",
    input: "Observed trajectories of tracked fish.",
    output: "Predicted fish locations for up to 10 future frames.",
    objective: "Develop data-driven or dynamic models of fish motion that anticipate where each fish will be.",
    diagramLabel: "Illustrative diagram: an observed path of six solid positions continues as ten hollow predicted positions",
  },
} as const;

export const illustrativeCaption = "Illustrative diagram. Invented positions, not competition data, footage, or model output.";

export const datasetCopy = {
  eyebrow: "Dataset and evaluation",
  heading: "What teams work with, and how results are judged",
  lead: "The competition uses real underwater video. Teams develop their methods on annotated training data and are evaluated on video they have not seen.",
  facts: [
    {
      id: "training-overview",
      title: "Annotated training data",
      body: "Registered teams receive training data with ground-truth information, along with technical specifications, to support development.",
    },
    {
      id: "unseen-video",
      title: "Previously unseen video",
      body: "At the start of the competition at CDC 2026, teams receive new video sequences and have time to test and refine their methods.",
    },
    {
      id: "separate-evaluation",
      title: "Three separate evaluations",
      body: "Final performance is evaluated on unseen data, with detection, tracking, and prediction evaluated separately.",
    },
  ],
  limits:
    "Metric definitions, scoring formulas, and data formats are provided by the organizers to registered teams. They are not published on this site, and no dataset or sample annotation is offered here.",
} as const;

export const photoCopy = {
  caption: "Illustrative photograph of a reef environment. It is not competition footage.",
} as const;

export const timelineCopy = {
  eyebrow: "Timeline",
  heading: "Key dates",
  lead: "Dates as announced on the official competition page. The status label reflects today's date.",
} as const;

export const leaderboardCopy = {
  eyebrow: "Results",
  heading: "Results by task",
  previewLead: "Each task will have its own ranking. Official results are not yet published.",
  emptyHeading: "Results have not been published",
  pending: "Official competition results will be available following organizer review.",
  emptyBody: "No scores, team names, or rankings are shown until the organizers approve them.",
  willShow: "When published, this tab will list teams for this task with the metric columns the organizers define.",
  pageContext:
    "Detection, tracking, and prediction are evaluated separately, so each task has its own leaderboard. Metric names, scoring direction, and publication status will follow the organizers' technical specifications, which have not been released publicly.",
} as const;

export const organizersCopy = {
  eyebrow: "Organizers",
  heading: "Organizing team",
  lead: "The competition is organized in collaboration with these University of Hawaiʻi units.",
  reviewNote: "Profiles summarize public university and lab pages.",
} as const;

export const portalPublicCopy = {
  heading: "Competition Portal",
  lead: "The portal is intended for participating teams to submit results for each task and for the organizers to review them.",
  status: "The competition submission portal is not currently accepting submissions.",
  access: "Participating teams will receive access instructions from the organizers.",
  contact: "Questions about the competition can be sent to the organizers.",
} as const;

/** Display titles for resource records on /resources. Falls back to the record's own title. */
export const resourceHeadings: Readonly<Record<string, { eyebrow: string; title: string }>> = {
  "official-competition": { eyebrow: "Official information", title: "Student competition announcement" },
  "official-conference": { eyebrow: "Official information", title: "IEEE CDC 2026 conference" },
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
    question: "What is the competition objective?",
    answer:
      "Student teams work with underwater video to find fish, follow individual fish over time, and predict where they will move next.",
  },
  {
    id: "three-tasks",
    question: "What are the three tasks?",
    answer:
      "Detection identifies and localizes individual fish in each video frame. Tracking associates detections across successive frames to maintain each fish's identity. Prediction uses observed trajectories to predict fish locations for up to 10 future frames.",
  },
  {
    id: "how-evaluated",
    question: "How are entries evaluated?",
    answer:
      "Final performance is evaluated on unseen data, with detection, tracking, and prediction evaluated separately. Metric definitions and scoring formulas have not been published on this site.",
  },
  {
    id: "eligibility",
    question: "Who can participate?",
    answer:
      "The competition is open to undergraduate and graduate students interested in control, machine learning, computer vision, robotics, marine applications, and related areas. A team has up to six students and one team leader, who may be a faculty member or postdoctoral researcher, and may include students from different institutions. Participation is limited to six teams.",
  },
  {
    id: "registration",
    question: "What was the registration deadline?",
    answer:
      "The registration deadline was October 15, 2026, or earlier if the six-team capacity was reached. The official competition page has the registration details.",
  },
  {
    id: "conference",
    question: "Where and when is the conference?",
    answer:
      "The 65th IEEE Conference on Decision and Control takes place December 15–18, 2026, in Honolulu, Hawaiʻi. The final competition and presentation is on December 18. The conference website has the program, venue, and travel information.",
  },
  {
    id: "portal",
    question: "Is the submission portal open?",
    answer:
      "The competition submission portal is not currently accepting submissions. Participating teams will receive access instructions from the organizers.",
  },
  {
    id: "results",
    question: "When will results be published?",
    answer:
      "Official competition results will be available following organizer review. Nothing has been published yet.",
  },
  {
    id: "details",
    question: "Where are data formats, metrics, and deadlines?",
    answer:
      "Registered teams receive annotated training data and technical specifications from the organizers. Those details are not published on this site.",
  },
  {
    id: "questions",
    question: "Who do I contact with other questions?",
    answer: "Email the organizers at the contact address listed on this page. Team leaders were asked to contact Prof. Monique Chyba before registering.",
  },
] as const;
