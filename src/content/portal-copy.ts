/**
 * Visitor-facing copy for the local demonstration portal.
 * Wording avoids implying real authentication, official receipt, or official validation.
 * Mandatory banner text lives in `portal.ts` (`portalNotice`).
 */

export const selectorCopy = {
  title: "Demo portal",
  description: "Choose a fictional identity to simulate authentication for this local demonstration, or rehearse the sign-in page.",
  workflowHeading: "How the demonstration works",
  steps: [
    { title: "Choose a simulated team", body: "Each demo team is an invented identity with its own submission history." },
    { title: "Add synthetic JSON files", body: "Submit built-in examples or your own invented JSON for each of the three tasks." },
    { title: "Switch to the demo organizer", body: "Inspect the same records without refreshing. Filter by team or task and open the JSON." },
  ],
  does: [
    "Checks that each file is valid JSON",
    "Keeps records in this browser tab's memory",
    "Lets the demo organizer open and close submissions",
  ],
  doesNot: [
    "Send files anywhere or store them permanently",
    "Evaluate, score, or publish results",
    "Confirm anything about the official competition",
  ],
  identityHeading: "Choose a simulated identity",
  identityNote: "Identities are simulated. No username, password, or credential is requested.",
  organizerGroup: "Organizer",
  teamGroup: "Demo teams",
} as const;

export const submitCopy = {
  title: "Submit synthetic JSON",
  description: "Add files for each task separately. A receipt records a local demonstration only.",
  acknowledgement: "I confirm that my files contain only independently invented synthetic data.",
  acknowledgementHint: "Required before file selection is enabled.",
  receiptNote: "This receipt is temporary. It does not confirm an official competition submission.",
} as const;

export const evaluationCopy = {
  heading: "Evaluation and publication",
  body: "Evaluation and results publication are unavailable in this demo. Scoring is not part of this demonstration, and no official validation is performed on submitted files.",
} as const;
