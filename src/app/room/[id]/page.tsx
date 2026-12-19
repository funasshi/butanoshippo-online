import { Suspense } from "react";
import RoomClient from "@/components/RoomClient";

export default function RoomPage({ params }: PageProps<"/room/[id]">) {
  // params はリクエスト時データなので Suspense の内側で読む（外側は静的に先読みされる）
  return (
    <Suspense fallback={<main className="min-h-dvh" />}>
      <Room params={params} />
    </Suspense>
  );
}

async function Room({ params }: { params: PageProps<"/room/[id]">["params"] }) {
  const { id } = await params;
  return <RoomClient roomId={id.toUpperCase()} />;
}
