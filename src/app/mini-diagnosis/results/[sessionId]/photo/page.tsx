import { RedoPhotoClient } from "@/components/mini-diagnosis/RedoPhotoClient";

export default async function MiniDiagnosisRedoPhotoPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return <RedoPhotoClient sessionId={sessionId} />;
}
