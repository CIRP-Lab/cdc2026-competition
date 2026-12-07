import { redirect } from "next/navigation";

// Phase 2.1B consolidated the gallery into the Challenge page. The route stays so earlier links still resolve.
export default function GalleryPage() {
  redirect("/challenge");
}
