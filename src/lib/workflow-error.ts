import { z } from "zod";

const text = z.string().transform((value) => value.slice(0, 500));
export const workflowErrorInput = z.object({ workflow: text, node: text.optional(), message: text.optional(), executionId: text.optional() }).strict();
