"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";


type Fields = { name: string; phone: string; email: string };
type Errors = Partial<Record<keyof Fields, string>>;

function validate({ name, phone, email }: Fields): Errors {
  const errors: Errors = {};
  if (name.trim().length < 2) errors.name = "Please enter your name.";
  if (!/^[+()\d\s.-]+$/.test(phone.trim()) || phone.replace(/\D/g, "").length < 7) errors.phone = "Enter a valid phone number (at least 7 digits).";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) errors.email = "Enter a valid email address.";
  return errors;
}

const FIELDS: { key: keyof Fields; label: string; type: string; autoComplete: string }[] = [
  { key: "name", label: "Name", type: "text", autoComplete: "name" },
  { key: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
  { key: "email", label: "Email", type: "email", autoComplete: "email" },
];

export function ContactForm({ questionId, sessionId, saved = false }: { questionId: string; sessionId: string; saved?: boolean }) {
  const [values, setValues] = useState<Fields>({ name: "", phone: "", email: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState<string | null>(null);

  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (done || saved) return <div role="status" className="flex items-start gap-3 rounded-2xl border bg-card p-4 text-sm">
    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
    <p>Your contact request is saved. Email follow-up is not enabled yet.</p>
  </div>;

  return <form noValidate className="space-y-3 rounded-2xl border bg-card p-4" aria-label="Contact request"
    onSubmit={async (event) => {
      event.preventDefault();
      if (sending) return;
      const found = validate(values);
      setErrors(found);
      if (Object.keys(found).length > 0) return;
      setSending(true); setError(null);
      try {
        const response = await fetch("/api/chat/contact", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionId, sessionId, name: values.name.trim(), phone: values.phone.trim(), email: values.email.trim() }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not save your details. Please try again.");
        setDone(values.name.trim());
      } catch (err) { setError(err instanceof Error ? err.message : "Could not save your details. Please try again."); }
      finally { setSending(false); }
    }}>
    <p className="text-sm text-muted-foreground">Save your contact details with this unanswered question. Email follow-up is not enabled yet.</p>
    {FIELDS.map(({ key, label, type, autoComplete }) => {
      const id = `contact-${questionId}-${key}`;
      return <div key={key} className="space-y-1">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        <Input id={id} type={type} autoComplete={autoComplete} disabled={sending} maxLength={key === "email" ? 254 : key === "phone" ? 40 : 120} value={values[key]}
          onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
          aria-invalid={errors[key] ? true : undefined} aria-describedby={errors[key] ? `${id}-error` : undefined}
          className="h-10 bg-background px-3 text-base md:text-base" />
        {errors[key] && <p id={`${id}-error`} className="text-sm text-destructive">{errors[key]}</p>}
      </div>;
    })}
    <p role="alert" className="text-sm text-destructive empty:hidden">{error}</p>
    <Button type="submit" disabled={sending} className="h-10 w-full rounded-xl">{sending ? "Saving…" : "Save contact request"}</Button>
  </form>;
}
