"use client";

import { BioQuizzView } from "@/components/sections/bioquizz-view";
import { useIsMounted } from "@/lib/use-is-mounted";

export default function BioQuizzPage() {
  const mounted = useIsMounted();
  if (!mounted) return <div className="min-h-[80vh]" />;
  return <BioQuizzView />;
}
