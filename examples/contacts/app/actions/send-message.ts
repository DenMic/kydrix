import { action } from "kydrix";
import { Message } from "../data/message";

export const sendMessage = action({
  implements: ["REQ-CONT-01"],
  input: Message,
  run: async (message, { db }) => {
    await db.save(Message, message);
    return { ok: true };
  },
});
