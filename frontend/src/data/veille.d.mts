import type { Species } from './species.types';

export type VeilleSource = { label: string; url: string; date: string };
export type DecouverteKind = 'espece' | 'etude' | 'film' | 'documentaire';
export type Decouverte = {
  id: string;
  kind: DecouverteKind;
  date: string;
  title: string;
  text: string;
  speciesIds?: string[];
  filmIds?: string[];
  sources: VeilleSource[];
};
export type Revision = {
  id: string;
  date: string;
  note: string;
  patch?: Partial<Omit<Species, 'id'>>;
  sources: VeilleSource[];
};

export const REVUE: { derniere: string; rythmeMois: number; rythme: string };
export function prochaineRevue(derniere?: string, mois?: number): string;
export function moisAnnee(day: string): string;
export const KIND_LABELS: Record<DecouverteKind, string>;
export const DECOUVERTES: Decouverte[];
export const REVISIONS: Revision[];
export function revisionOf(speciesId: string): Revision | undefined;
export function decouvertesOf(speciesId: string): Decouverte[];
export function decouvertesOfFilm(filmId: string): Decouverte[];
