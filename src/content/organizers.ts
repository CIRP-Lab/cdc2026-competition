/**
 * Organizer roster for the public site.
 *
 * Provenance (verified December 6, 2026):
 * - Monique Chyba: University of Hawaiʻi at Mānoa faculty profile (https://math.hawaii.edu/wordpress/people/chyba/).
 *   IEEE names her as the contact for team leaders (https://cdc2026.ieeecss.org/students/student-competition).
 * - Huaijin Chen, Lukas Moroz, Peter Law: CIRP Lab people page (https://hgchen.com/cirp-lab/people/).
 *
 * The roster was supplied by the project owner. IEEE's competition page names only Monique Chyba,
 * so everyone appears under a neutral "Organizing team" designation. The organizers should review
 * names, affiliations, and biographies before publication.
 *
 * Headshots: none of the sources states reuse terms, so every profile uses an initials avatar.
 * PLACEHOLDER[PH-ORGANIZER-LOGO-001]: Retired. Add an approved logo or headshot only with written permission.
 */
export interface OrganizerProfile {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly designation: "Organizing team";
  readonly title: string;
  readonly affiliation: string;
  readonly biography: string;
  readonly note?: string;
  readonly link: { readonly label: string; readonly url: string };
}

const labDirectory = "https://hgchen.com/cirp-lab/people/";

export const organizerProfiles: readonly OrganizerProfile[] = [
  {
    id: "monique-chyba",
    name: "Monique Chyba",
    initials: "MC",
    designation: "Organizing team",
    title: "Professor",
    affiliation: "Department of Mathematics, University of Hawaiʻi at Mānoa",
    biography: "Researches control theory and differential geometry. Joined the Department of Mathematics in 2002 after a Ph.D. at the Université de Bourgogne.",
    note: "Listed by IEEE as the contact for team leaders.",
    link: { label: "University profile", url: "https://math.hawaii.edu/wordpress/people/chyba/" },
  },
  {
    id: "huaijin-chen",
    name: "Huaijin Chen",
    initials: "HC",
    designation: "Organizing team",
    title: "Assistant Professor of Computer Science",
    affiliation: "University of Hawaiʻi at Mānoa",
    biography: "Directs the Computational Imaging and Robotic Perception (CIRP) Lab, whose work spans computational imaging, computer vision, and robotic perception.",
    link: { label: "Personal website", url: "https://hgchen.com" },
  },
  {
    id: "lukas-moroz",
    name: "Lukas Moroz",
    initials: "LM",
    designation: "Organizing team",
    title: "Undergraduate researcher, CIRP Lab",
    affiliation: "Information and Computer Sciences, University of Hawaiʻi at Mānoa",
    biography: "Computer science undergraduate in the CIRP Lab, with research interests in field robotics for palm health.",
    link: { label: "CIRP Lab people", url: labDirectory },
  },
  {
    id: "peter-law",
    name: "Peter Law",
    initials: "PL",
    designation: "Organizing team",
    title: "Undergraduate researcher, CIRP Lab",
    affiliation: "University of Hawaiʻi at Mānoa",
    biography: "Studies mechanical engineering and computer science, and works on a robot learning framework that simulates tactile sensors.",
    link: { label: "CIRP Lab people", url: labDirectory },
  },
];
