# Media asset guide

Store browser-delivered files in `public/assets/` with lowercase, hyphenated filenames. Use JPEG or WebP for photographs and PNG for transparent raster artwork. Supply the original pixel width and height and descriptive alt text. Aim for at least 1,200 pixels wide for landscape photographs. Keep text and annotations outside the photo when possible.

## Existing photographs

| Registry ID | Local file | Credit and provenance |
| --- | --- | --- |
| `PH-HERO-001` | `parrotfish-guam.jpg` | NOAA Fisheries / Kaylyn McCoy. U.S. public domain. PNG converted to JPEG. [Source file and license](https://commons.wikimedia.org/wiki/File:Parrotfish_school_over_coral_reef_Guam_2022.png) |

The Challenge page identifies this photograph as illustrative. The Gallery route now redirects to Challenge. The two former gallery photographs (Baker Island anthias, Atlantic roughy) were removed in Phase 2.1B and their registry IDs are kept as `removed`. Keep credits and permissions on record for replacements. Images require permission for public display even when the source is a competition or lab website.

## Replace an image

1. Confirm permission and add the file to `public/assets/`.
2. Use the matching ID in `src/content/placeholders.ts`. Set the new `src` beginning with `/assets/`, `alt`, `credit`, dimensions, and `role`. Keep `role: "illustrative"` for stock photography and use `role: "competition"` for cleared competition material.
3. Update the registry source, license, and status. Update the title and caption in `src/content/gallery.ts` beside its `PLACEHOLDER[...]` marker.
4. Rebuild and check the image at desktop and mobile widths. A missing file or failed request displays a fallback. The Next.js image component selects responsive variants.

For a future frame viewer, prepare an ordered set of same-size consecutive stills from one cleared clip and document the original clip and permissions in the registry.

## Organizer headshots and logos

No headshot or logo is used. None of the public sources states reuse terms, so every organizer profile shows an initials avatar. To add one, obtain written permission and the original file, assign a new `PH-*` ID, and render it beside the profile in `src/components/sections/organizers-section.tsx`.

## Diagrams

The three task diagrams and the hero graphic are original inline SVG drawn for this site from invented positions. They contain no competition data, footage, or model output and carry no credit requirement.
