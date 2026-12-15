import React, { Suspense } from "react";
import { CreateRoomClient } from "@/components/CreateRoomClient";

export default function CreateRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-zinc-400">
          Loading room creator…
        </div>
      }
    >
      <CreateRoomClient />
    </Suspense>
  );
}
