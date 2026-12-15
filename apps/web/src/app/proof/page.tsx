import type { Metadata } from "next";
import { ProofClient } from "@/components/ProofClient";

export const metadata: Metadata = {
  title: "Proof — LiveSplit",
  description:
    "Verify any LiveSplit payment proof locally in your browser using SHA-256.",
};

export default function ProofPage() {
  return <ProofClient />;
}
