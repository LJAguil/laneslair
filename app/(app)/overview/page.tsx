import { redirect } from "next/navigation";

/** Preserve bookmarks while keeping a single daily home. */
export default function OverviewPage() {
  redirect("/#progress");
}
