// implements: REQ-CONT-01
import { entity } from "kydrix/data";
import { z } from "zod";

export const Message = entity(
  "Message",
  z.object({
    name: z.string().trim().min(1, "Enter your name"),
    email: z.email("Enter a valid email"),
    body: z.string().trim().min(1, "Enter a message").max(2000, "Use 2000 characters at most"),
  }),
);
