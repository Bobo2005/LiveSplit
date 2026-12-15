import React, { Suspense } from "react";
import { ReceiptClient } from "@/components/ReceiptClient";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-20 text-center text-sm text-zinc-400">
          Loading receipt…
        </div>
      }
    >
      <ReceiptClient roomId={id} />
    </Suspense>
  );
}
