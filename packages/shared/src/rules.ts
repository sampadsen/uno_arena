import type { CardInstance, GameMode } from "./cards";

export type PlayerId = string;
export interface Rng { next(): number; shuffle<T>(items: readonly T[]): T[] }  // CSPRNG on server, seeded in tests

/** SERVER-ONLY. Contains hands and deck order. Must never be serialised; use toPlayerView() (protocol.ts). */
export interface BaseGameState {
  mode: GameMode;
  version: number;
  players: { id: PlayerId; hand: CardInstance[]; eliminated: boolean; teamId: string | null }[];
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  currentIndex: number;
  direction: 1 | -1;
  currentColor: string | null;
  pending: unknown[];            // stacked penalties, dare prompts, links... mode-owned
  turnDeadline: number | null;   // epoch ms, server clock only
}

export interface GameEvent { type: string; actor?: PlayerId; data?: Record<string, unknown> }
export type Outcome<S> = { ok: true; state: S; events: GameEvent[] } | { ok: false; code: string };

export type PlayAction = { playerId: PlayerId; cardId: string; chosenColor?: string; targetId?: PlayerId };
export type Effect = { type: string; source: PlayerId; payload?: Record<string, unknown> };
export type WinResult = { winners: PlayerId[]; reason: string };

/** Every mode implements this. The engine core only ever talks to this interface. All methods are pure. */
export interface GameModeRules<S extends BaseGameState = BaseGameState> {
  readonly mode: GameMode;
  createDeck(): CardInstance[];
  getInitialState(playerIds: PlayerId[], rng: Rng, opts?: Record<string, unknown>): S;
  isCardPlayable(state: S, playerId: PlayerId, card: CardInstance): boolean;
  playCard(state: S, action: PlayAction, rng: Rng): Outcome<S>;
  drawCard(state: S, playerId: PlayerId, rng: Rng): Outcome<S>;
  resolveEffect(state: S, effect: Effect, rng: Rng): Outcome<S>;
  getNextPlayer(state: S): PlayerId;
  checkWin(state: S): WinResult | null;
  checkElimination(state: S): PlayerId[];
  calculateScore(state: S): Record<PlayerId, number>;
  handleTurnTimeout(state: S, rng: Rng): Outcome<S>;
}
