# Media asset guide

Store browser-delivered files in `public/assets/` with lowercase, hyphenated filenames. Use JPEG or WebP for photographs and PNG for transparent raster artwork. Supply the original pixel width and height and descriptive alt text. Aim for at least 1,600 pixels wide for replacement hero photographs and 1,200 pixels for landscape gallery stills. Keep text and annotations outside the photo when possible.

## Existing photographs

| Registry ID | Local file | Credit and provenance |
| --- | --- | --- |
| `PH-HERO-001` | `parrotfish-guam.jpg` | NOAA Fisheries / Kaylyn McCoy. U.S. public domain. PNG converted to JPEG. [Source file and license](https://commons.wikimedia.org/wiki/File:Parrotfish_school_over_coral_reef_Guam_2022.png) |
| `PH-GALLERY-001` | `anthias-baker-island.jpg` | NOAA Fisheries. U.S. public domain. PNG converted to JPEG. [Source file and license](https://commons.wikimedia.org/wiki/File:Baker_Island_reef_Anthias_2023.png) |
| `PH-GALLERY-002` | `atlantic-roughy.jpg` | NOAA Photo Library / Lophelia II 2010 expedition. U.S. public domain. [Source file and license](https://commons.wikimedia.org/wiki/File:Hoplostethus_occidentalis_school.jpg) |

The gallery and homepage identify these photographs as illustrative. Keep credits and permissions on record for replacements. Images require permission for public display even when the source is a competition or lab website.

## Replace an image

1. Confirm permission and add the file to `public/assets/`.
2. Use the matching ID in `src/content/placeholders.ts`. Set the new `src` beginning with `/assets/`, `alt`, `credit`, dimensions, and `role`. Keep `role: "illustrative"` for stock photography and use `role: "competition"` for cleared competition material.
3. Update the registry source, license, and status. For a gallery still, update the title and caption in `src/content/gallery.ts` beside its `PLACEHOLDER[...]` marker.
4. Rebuild and check the image at desktop and mobile widths. A missing file or failed request displays a fallback. The Next.js image component selects responsive variants.

For a future frame viewer, prepare an ordered set of same-size consecutive stills from one cleared clip and document the original clip and permissions in the registry.
