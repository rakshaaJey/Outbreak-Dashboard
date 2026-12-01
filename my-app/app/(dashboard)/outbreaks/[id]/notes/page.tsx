import { redirect } from "next/navigation";

// The Notes tab now lives under Documentation — keep old links working.
export default async function NotesRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/outbreaks/${id}/documentation`);
}
