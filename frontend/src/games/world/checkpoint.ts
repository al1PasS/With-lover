import { request } from "../../api/client";
import { demoActivity } from "../../Activity";
import { demoIdentity } from "../../members";
import { demo } from "../gamesApi";
import type { Checkpoint } from "./exploration";

const key = (user: string) => "shiguang:camp-world:" + demoIdentity(user);

export async function loadWorld(
  user: string,
  signal: AbortSignal,
): Promise<Checkpoint | undefined> {
  if (!demo) return request("/games/camp/checkpoint", { signal });
  return JSON.parse(localStorage.getItem(key(user)) || "null") ?? undefined;
}
export async function saveWorld(
  user: string,
  checkpoint: Checkpoint,
): Promise<Checkpoint> {
  if (!demo)
    return request("/games/camp/checkpoint", {
      method: "PUT",
      body: JSON.stringify(checkpoint),
    });
  const prev = JSON.parse(localStorage.getItem(key(user)) || "null");
  if ((prev?.revision ?? 0) !== checkpoint.revision)
    throw Error("已有新存档，请刷新后继续");
  const saved = { ...checkpoint, revision: checkpoint.revision + 1 };
  localStorage.setItem(key(user), JSON.stringify(saved));
  demoActivity(
    "games",
    "camp-world",
    "updated",
    "松湖七夜",
    "保存了大世界探索进度",
    "/play/camp",
  );
  return saved;
}
