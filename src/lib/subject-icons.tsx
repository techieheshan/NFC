import { createElement } from "react";
import {
  Atom, BookOpen, Brain, Briefcase, Calculator, Camera, Code, Cpu, Dna, Drama, Dumbbell, FlaskConical, Globe, HeartPulse,
  Landmark, Languages, Leaf, Microscope, Monitor, Music, Palette, PenTool, Ruler, Scale, Sigma, Telescope, TrendingUp,
  type LucideIcon,
} from "lucide-react";

/**
 * The icons a subject may wear (board "Subjects with icon picker").
 *
 * `Subject.icon` stores one of these KEYS, never a component or a URL, so a rename of an icon here cannot break a row, and an unknown
 * key (a hand-edited row) draws the neutral icon instead of crashing. NULL = nothing chosen yet. Same idea as `hall-icons.tsx`.
 */
export const SUBJECT_ICONS: Record<string, LucideIcon> = {
  book: BookOpen,
  chemistry: FlaskConical,
  physics: Atom,
  biology: Dna,
  microscope: Microscope,
  maths: Calculator,
  sigma: Sigma,
  ruler: Ruler,
  english: Languages,
  globe: Globe,
  computer: Monitor,
  code: Code,
  chip: Cpu,
  business: Briefcase,
  growth: TrendingUp,
  law: Scale,
  history: Landmark,
  art: Palette,
  design: PenTool,
  music: Music,
  drama: Drama,
  camera: Camera,
  sport: Dumbbell,
  health: HeartPulse,
  mind: Brain,
  nature: Leaf,
  space: Telescope,
};

export const SUBJECT_ICON_KEYS = Object.keys(SUBJECT_ICONS);

export const NEUTRAL_SUBJECT_ICON = "book";

/** Is this a key the picker offers? (Used by the server action: anything else is refused, never stored.) */
export function isSubjectIconKey(v: unknown): v is string {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(SUBJECT_ICONS, v);
}

/** Never throws: a null or unknown key still gives an icon. */
export function subjectIcon(key: string | null | undefined): LucideIcon {
  return (isSubjectIconKey(key) && SUBJECT_ICONS[key]) || SUBJECT_ICONS[NEUTRAL_SUBJECT_ICON];
}

export function SubjectIcon({ icon, className }: { icon: string | null | undefined; className?: string }) {
  return createElement(subjectIcon(icon), { className, "aria-hidden": true });
}
