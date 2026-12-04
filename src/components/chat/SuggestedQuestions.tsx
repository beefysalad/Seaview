import { Button } from "@/components/ui/button";
import { Clock3, Coffee, CarFront, Waves } from "lucide-react";

const questions = [
  { label: "Check-in time", message: "What time is check-in?", icon: Clock3 },
  { label: "Breakfast hours", message: "What are the breakfast hours?", icon: Coffee },
  { label: "Parking", message: "Is parking available?", icon: CarFront },
  { label: "Pool hours", message: "What are the pool hours?", icon: Waves },
];

export function SuggestedQuestions({ disabled, onSend }: { disabled: boolean; onSend: (message: string) => void }) {
  return <div aria-label="Suggested questions" className="flex flex-wrap gap-2">
    {questions.map(({ label, message, icon: Icon }) => (
      <Button key={label} variant="outline" disabled={disabled} onClick={() => onSend(message)}
        className="min-h-11 rounded-full bg-card px-4 text-sm font-medium hover:bg-muted"><Icon aria-hidden="true" />{label}</Button>
    ))}
  </div>;
}
