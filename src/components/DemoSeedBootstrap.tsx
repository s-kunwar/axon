"use client";

import { useEffect } from "react";
import { DEMO_MODE } from "@/lib/demo-config";
import { ensureDemoSeeded } from "@/lib/demo-seed";

export default function DemoSeedBootstrap() {
  useEffect(() => {
    if (!DEMO_MODE) return;
    void ensureDemoSeeded().catch(() => undefined);
  }, []);

  return null;
}
