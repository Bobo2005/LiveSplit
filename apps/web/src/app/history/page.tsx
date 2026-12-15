import type { Metadata } from "next";
import { HistoryClient } from "@/components/HistoryClient";

export const metadata: Metadata = {
  title: "History — LiveSplit",
  description: "Browse past and active LiveSplit sessions and open verified receipts.",
};

export default function HistoryPage() {
  return <HistoryClient />;
}
