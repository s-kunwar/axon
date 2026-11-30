"use client";

import { useEffect } from "react";
import { LOCAL_DATA_MODE } from "@/lib/demo-config";
import { ensureDemoSeeded } from "@/lib/demo-seed";

export default function DemoSeedBootstrap() {
  useEffect(() => {
    if (!LOCAL_DATA_MODE) return;
    void ensureDemoSeeded().catch(() => undefined);
  }, []);

  return null;
}
