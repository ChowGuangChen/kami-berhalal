import { Suspense } from "react";
import { TakeSurvey } from "@/modules/viability/survey/TakeSurvey";

// Public survey page that respondents open from the link or QR code.
export default function Page({ params }: PageProps<"/s/[id]">) {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Inner params={params} />
    </Suspense>
  );
}

async function Inner({ params }: { params: PageProps<"/s/[id]">["params"] }) {
  const { id } = await params;
  return <TakeSurvey id={id} />;
}
