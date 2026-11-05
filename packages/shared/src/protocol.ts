import { z } from "zod";
import { GameMode, type CardInstance } from "./cards";
import type { PlayerId } from "./rules";

const RoomCode = z.string().regex(/^\d{6}$/);
const Name = z.string().trim().min(1).max(20);

/** Client -> server. Intents carry IDs only, never card contents, scores or turn info. Server re-validates all of it. */
export const ClientIntent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("room:create"), playerCount: z.number().int().min(2).max(6), mode: GameMode, name: Name, avatar: z.string().max(24) }),
  z.object({ type: z.literal("room:join"), code: RoomCode, name: Name, avatar: z.string().max(24) }),
  z.object({ type: z.literal("room:resume"), sessionToken: z.string().min(16).max(128) }),
  z.object({ type: z.literal("room:leave") }),
  z.object({ type: z.literal("lobby:setMode"), mode: GameMode }),
  z.object({ type: z.literal("lobby:ready"), ready: z.boolean() }),
  z.object({ type: z.literal("lobby:start") }),
  z.object({ type: z.literal("game:play"), cardId: z.string(), chosenColor: z.string().optional(), targetId: z.string().optional() }),
  z.object({ type: z.literal("game:draw") }),
  z.object({ type: z.literal("game:pass") }),
  z.object({ type: z.literal("game:uno") }),
  z.object({ type: z.literal("game:challengeUno"), targetId: z.string() }),
  z.object({ type: z.literal("game:challenge") }),
  z.object({ type: z.literal("game:accept") }),
  z.object({ type: z.literal("game:flex"), cardId: z.string(), chosenColor: z.string().optional(), targetId: z.string().optional() }),
  z.object({ type: z.literal("game:target"), targetId: z.string() }),
  z.object({ type: z.literal("play:bots"), playerCount: z.number().int().min(2).max(4), name: Name, avatar: z.string().max(24), mode: GameMode.optional() }),
  z.object({ type: z.literal("play:online"), playerCount: z.number().int().min(2).max(4), name: Name, avatar: z.string().max(24) }),
  z.object({ type: z.literal("online:cancel") }),
]);
export type ClientIntent = z.infer<typeof ClientIntent>;

/** Error codes map to i18n keys `errors.<CODE>`. Raw errors never reach the UI. */
export const ERROR_CODES = ["ROOM_NOT_FOUND", "ROOM_FULL", "ROOM_EXPIRED", "NOT_HOST", "NOT_YOUR_TURN",
  "ILLEGAL_MOVE", "RATE_LIMITED", "SESSION_INVALID", "BAD_REQUEST",
  "MODE_UNAVAILABLE", "GAME_IN_PROGRESS", "SERVER_BUSY", "NOT_ENOUGH_PLAYERS"] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export type Connection = "ONLINE" | "CONNECTING" | "RECONNECTING" | "DISCONNECTED";

/** A card as the recipient may see it. Opponent cards are NEVER sent as CardView, only as counts. */
export type CardView = CardInstance;

export interface PublicPlayer {
  id: PlayerId; name: string; avatar: string; connection: Connection;
  isHost: boolean; handCount: number; eliminated: boolean; teamId: string | null; links: PlayerId[]; isBot: boolean; ready: boolean;
}

/** The ONLY game payload a client ever receives. Built per-recipient by the server's toPlayerView(). */
export interface PlayerView {
  roomCode: string; mode: GameMode; version: number;
  you: { id: PlayerId; hand: CardView[]; playableCardIds: string[]; flexPlayableIds?: string[] };
  players: PublicPlayer[];
  drawCount: number; topDiscard: CardView | null; currentColor: string | null;
  currentPlayerId: PlayerId; direction: "CLOCKWISE" | "COUNTERCLOCKWISE";
  side?: "LIGHT" | "DARK"; turnSecondsLeft: number | null;
  canPass: boolean; winnerId: string | null; last: { type: string; actor: string; defId?: string; n?: number; color?: string }[];
  // Flex mode extras
  powerCards?: Record<string, "GREEN" | "RED">;
  // No Mercy extras
  pendingStack?: number; minStackValue?: number; eliminatedIds?: string[];
  // Challenge / target pending
  pendingChallenge?: { type: "w4" | "wdc"; challengerId: string };
  pendingTarget?: { type: "tgt-d2" | "swap" | "roulette"; actorId: string };
}

export type ServerMessage =
  | { type: "room:state"; room: { code: string; mode: GameMode; maxPlayers: number; players: PublicPlayer[]; phase: "LOBBY" | "PLAYING" | "RESULTS"; kind: "friends" | "bots" | "online"; hostId: string; youId: string }; sessionToken?: string }
  | { type: "game:view"; view: PlayerView }
  | { type: "queue:status"; found: number; needed: number; secondsLeft: number }
  | { type: "game:event"; event: { type: string; actor?: PlayerId; data?: Record<string, unknown> } }
  | { type: "error"; code: ErrorCode };
