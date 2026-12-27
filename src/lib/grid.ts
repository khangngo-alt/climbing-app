// What the profile's grid shows. Pure, with type-only imports, so the tests can load it.
import type { AppState, Post, SavedDraft } from '../types';

export type MyClimb = { id: string; at: number } & ({ kind: 'post'; climb: Post } | { kind: 'draft'; climb: SavedDraft });

const pinnedAt = (c: MyClimb) => (c.kind === 'post' ? (c.climb.pinnedAt ?? 0) : 0);

/** Your posts and unposted drafts together: pinned ones, then the rest, each newest first. */
export function myClimbs({ posts, drafts }: Pick<AppState, 'posts' | 'drafts'>, me: string): MyClimb[] {
  return [
    ...posts.filter((p) => p.authorId === me).map((climb): MyClimb => ({ kind: 'post', id: climb.id, at: climb.createdAt, climb })),
    ...drafts.map((climb): MyClimb => ({ kind: 'draft', id: climb.id, at: climb.savedAt, climb })),
  ].sort((a, b) => pinnedAt(b) - pinnedAt(a) || b.at - a.at);
}
