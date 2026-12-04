"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ChatInput({ disabled, onSend }: { disabled: boolean; onSend: (message: string) => void }) {
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const wasWaiting = useRef(false);
  useEffect(() => {
    if (wasWaiting.current && !disabled) input.current?.focus();
    wasWaiting.current = disabled;
  }, [disabled]);
  return <form className="flex items-center gap-3" onSubmit={(event) => {
    event.preventDefault();
    if (!value.trim() || disabled) return;
    onSend(value.trim());
    setValue("");
  }}>
    <label htmlFor="guest-message" className="sr-only">Your question</label>
    <Input ref={input} id="guest-message" value={value} onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => { if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault(); }}
      disabled={disabled} maxLength={2000} autoComplete="off" placeholder="Ask about your stay"
      className="h-[52px] flex-1 rounded-full border-[1.5px] bg-card px-[22px] text-[15px] md:text-[15px]" />
    <Button type="submit" disabled={disabled || !value.trim()} aria-label="Send message" className="size-[52px] shrink-0 rounded-full">
      <ArrowRight className="size-5" aria-hidden="true" />
    </Button>
  </form>;
}
