"use client";

import { useEffect } from "react";

export function ScrollToHash() {
  useEffect(() => {
    const id = window.location.hash.slice(1);

    if (!id) return;

    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView();
    }, 500);

    return () => window.clearTimeout(timer);
  }, []);

  return null;
}
