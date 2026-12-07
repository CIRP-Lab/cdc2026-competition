import type { ChallengeTask, CompetitionInformation } from "../types/competition";

export const officialCompetitionUrl = "https://cdc2026.ieeecss.org/students/student-competition";
export const officialConferenceUrl = "https://cdc2026.ieeecss.org/";

/** Conference facts verified against https://cdc2026.ieeecss.org/ on December 6, 2026. */
export const conference = {
  name: "65th IEEE Conference on Decision and Control",
  shortName: "IEEE CDC 2026",
  dates: "December 15–18, 2026",
  location: "Honolulu, Hawaiʻi",
  venue: "Hilton Hawaiian Village",
  sponsors: "IEEE and the IEEE Control Systems Society",
  url: officialConferenceUrl,
} as const;

/** Eligibility as stated on the official competition page. */
export const eligibility = {
  audience: "Undergraduate and graduate students interested in control, machine learning, computer vision, robotics, marine applications, and related areas.",
  teamComposition: "Up to six students and one team leader, who may be a faculty member or postdoctoral researcher. Teams may include students from different institutions.",
  capacity: "Participation is limited to six teams.",
} as const;

export const competition = {
  title: "Modeling Life Underwater",
  subtitle: "A Fish Detection, Tracking, and Prediction Challenge",
  conference: "2026 IEEE Conference on Decision and Control Student Competition",
  description: "Student teams work with underwater video to locate fish, follow individual fish across frames, and predict where they will move next.",
  location: "Honolulu, Hawaiʻi",
  dates: [
    {
      id: "training-materials",
      label: "Training materials",
      displayDate: "Early October 2026",
      description: "Organizer-announced timing for providing annotated training data and technical specifications to registered teams.",
    },
    {
      id: "registration-deadline",
      label: "Registration deadline",
      displayDate: "October 15, 2026",
      date: "2026-10-15",
      description: "Registration could close earlier if all six team slots were filled.",
    },
    {
      id: "final-competition",
      label: "Final competition and presentations",
      displayDate: "December 18, 2026",
      date: "2026-12-18",
      description: "Teams present their approaches and results at CDC 2026 in Honolulu.",
    },
  ],
  organizers: [
    "Department of Mathematics, University of Hawaiʻi at Mānoa",
    "Department of Information and Computer Sciences, University of Hawaiʻi at Mānoa",
    "Pacific Aquaculture and Coastal Resources Center, University of Hawaiʻi at Hilo",
  ],
  contact: "cdcchallenge2026@gmail.com",
  officialLinks: [
    { label: "Official CDC 2026 competition page", url: officialCompetitionUrl },
    { label: "IEEE CDC 2026 conference", url: "https://cdc2026.ieeecss.org/" },
  ],
  teamLimit: 6,
  studentLimitPerTeam: 6,
  leaderLimitPerTeam: 1,
  evaluation: "The organizers evaluate detection, tracking, and prediction separately on unseen video.",
} as const satisfies CompetitionInformation;

export const tasks = [
  {
    id: "detection",
    title: "Detection",
    description: "Locate individual fish in each video frame.",
    position: 1,
    resourceIds: ["official-competition", "technical-reference"],
    status: "confirmed",
  },
  {
    id: "tracking",
    title: "Tracking",
    description: "Match detections across successive frames so each fish keeps the same identity.",
    position: 2,
    resourceIds: ["official-competition", "technical-reference"],
    status: "confirmed",
  },
  {
    id: "prediction",
    title: "Prediction",
    description: "Use observed trajectories to predict where fish will be for up to 10 future frames.",
    position: 3,
    resourceIds: ["official-competition", "technical-reference"],
    status: "confirmed",
  },
] as const satisfies readonly ChallengeTask[];
