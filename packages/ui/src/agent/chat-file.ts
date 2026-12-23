import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ifExists } from "@kydrix/core";
import { savedChatSchema, type SavedChat } from "./chat.js";

const MAX_CHATS = 20;

/** A cache that Git ignores in every project: a conversation is private to one person. */
const chatFolder = (dir: string): string => join(dir, "node_modules", ".cache", "kydrix", "chats");

const chatFile = (dir: string, id: string): string => join(chatFolder(dir), `${id}.json`);

/** Undefined when the file is damaged, for example by a computer that turned off. */
async function readChat(file: string): Promise<SavedChat | undefined> {
  try {
    return savedChatSchema.parse(JSON.parse(await readFile(file, "utf8")));
  } catch {
    return undefined;
  }
}

/** The conversations of the project, from the newest. The oldest ones are deleted. */
export async function readChats(dir: string): Promise<readonly SavedChat[]> {
  const names = (await ifExists(readdir(chatFolder(dir)))) ?? [];
  const files = names.filter((name) => name.endsWith(".json"));
  const found = await Promise.all(files.map((name) => readChat(join(chatFolder(dir), name))));
  const chats = found
    .filter((chat) => chat !== undefined)
    .toSorted((one, other) => other.changedAt - one.changedAt);
  const old = chats.slice(MAX_CHATS);
  await Promise.all(old.map(({ id }) => rm(chatFile(dir, id), { force: true })));
  return chats.slice(0, MAX_CHATS);
}

export async function writeChat(dir: string, chat: SavedChat): Promise<void> {
  await mkdir(chatFolder(dir), { recursive: true });
  await writeFile(chatFile(dir, chat.id), JSON.stringify(chat));
}
