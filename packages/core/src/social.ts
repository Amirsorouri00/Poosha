// Community helpers shared by web and mobile: a look becomes a post snapshot, and a friend's look is restyled from your
// own closet with the same honest matching as Discover (no invented pieces).
import { CATEGORIES, type Category, type Garment, type Look } from './index.ts';
import { matchCloset, recreate, type Match } from './inspo.ts';

export interface PostPiece { name: string; category: Category; color: string; image?: string | null }
export interface LookSnap { title: string; occasion: string; pieces: PostPiece[] }
export interface Card { handle: string; name: string; public: boolean }
export interface Post {
  id: string; by: Card; mine: boolean; look: LookSnap; caption: string; place: string; audience: 'followers' | 'public';
  status: 'pending' | 'review' | 'ok' | 'hidden'; created: number; likes: number; liked: boolean; comments: number;
  restyleOf: { id: string | null; by: Card | null } | null; weekLikes?: number;
  commentList?: { id: string; by: Card; text: string; created: number; mine: boolean; canDelete: boolean }[];
}
export interface ProfileView extends Card {
  bio: string; me: boolean; follow: 'none' | 'requested' | 'following'; followsMe: boolean; followers: number; following: number; posts: Post[]; locked: boolean;
}

const MAX_IMAGE = 1_400_000;
/** A saved look as a post: names, categories, colours and the garments' own photos. Sample pieces and the closet itself are never sent. */
export function lookToSnap(look: Look, byId: Map<string, Garment>, withPhotos = true): LookSnap | null {
  const pieces = look.ids.map((id) => byId.get(id)).filter((g): g is Garment => !!g && !g.sample).slice(0, 8)
    .map((g) => ({ name: g.name.slice(0, 60), category: g.category, color: g.color, image: withPhotos && g.image?.startsWith('data:image/') && g.image.length <= MAX_IMAGE ? g.image : null }));
  return pieces.length ? { title: look.title.slice(0, 80), occasion: look.occasion, pieces } : null;
}

/** Restyle a friend's look from your closet: each of their pieces → your closest owned piece, or an honest no-match. */
export function restyle(snap: LookSnap, wardrobe: Garment[]): { matches: Match[]; ids: string[]; missing: string[] } {
  const matches = matchCloset(snap.pieces.map((p) => ({ category: p.category, color: p.color, confidence: 1 })), wardrobe.filter((g) => !g.sample));
  return { matches, ...recreate(matches) };
}

export const HANDLE = /^[a-z0-9_.]{3,24}$/;
export const statusText: Record<Post['status'], string> = {
  ok: '', pending: 'در انتظار بررسی عکس؛ فقط خودت می‌بینی.', review: 'در دست بررسی؛ فعلاً فقط خودت می‌بینی.', hidden: 'پنهان شد؛ با قوانین جامعه سازگار نبود.',
};
export const audienceText = (a: Post['audience']) => (a === 'public' ? 'عمومی' : 'دنبال‌کننده‌ها');
export const pieceLine = (p: PostPiece) => `${CATEGORIES[p.category] ?? p.category} · ${p.name}`;
