"use client";

import { useEffect } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

export function AnimatedNumber({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const reduced = useReducedMotion();
  const motionValue = useMotionValue(reduced ? value : 0);
  const text = useTransform(motionValue, (v) => v.toFixed(decimals));
  useEffect(() => {
    const controls = animate(motionValue, value, { duration: reduced ? 0 : 0.7, ease: "easeOut" });
    return () => controls.stop();
  }, [value, reduced, motionValue]);
  return <motion.span>{text}</motion.span>;
}
