export type Rubric = 'day' | 'week' | 'month';
export type ReactionKind = 'heart' | 'fire' | 'drool' | 'lol' | 'puke' | 'pig';

export interface Win { kind: Rubric; start: number }
export interface Dish { name: string; grams: number; kcal: number }
export interface Macros { protein: number; fat: number; carbs: number }
export interface DetailItem { name: string; grams: number; kcal: number; base: number }
export interface Detail { items: DetailItem[]; base: { name: string; grams: number; kcal: number }[]; until: number }

export interface Meal {
  id: number;
  author: number;
  name: string;
  avatar: string;
  at: number;
  kcal_min: number | null;
  kcal_max: number | null;
  kcal_hidden?: boolean;
  items: string[];
  photo: string;
  photos?: string[];
  mine: boolean;
  removable?: boolean;
  joke?: string;
  likes: number;
  liked: boolean;
  reaction: ReactionKind | null;
  kinds: Partial<Record<ReactionKind, number>>;
  likers: string[];
  comments: number;
  wins: Win[];
  newcomer?: boolean;
  ideas?: string[];
  dishes: Dish[] | null;
  macros: Macros | null;
  detail?: Detail;
  preview?: string;
}

export interface DayStats { start: number; meals: number; people: number; kcal: number }
export interface Mayor { id: number; name: string; avatar: string; kcal: number | null; photos: number; start: number }
export interface Pin { start: number; end: number; meal: number | null }
export interface FreshPerson { id: number; name: string; avatar: string; streak: number | null; meals: number[] }

export interface Home {
  meals: number[];
  days: DayStats[];
  more: boolean;
  fresh: FreshPerson[];
  pins: Record<Rubric, Pin | null>;
  mayor: Mayor | null;
}

export interface Badge { code: string; title: string; why: string; count?: number }
export interface Streak { now: number; best: number }

export interface PersonData {
  id: number;
  name: string;
  avatar: string;
  mayor: boolean;
  me: boolean;
  week: { kcal: number | null; place: number | null };
  total: number;
  last: number | null;
  meals: number[];
  streak?: Streak;
  chart?: (number | null)[];
  favorite?: { name: string; count: number } | null;
  badges?: Badge[];
  error?: string;
}

export interface BoardRow { id: number; name: string; avatar: string; kcal: number | null; photos: number; me: boolean }
export interface BoardData { week: BoardRow[]; all: BoardRow[]; mayor: Mayor | null }

export interface Mention { id: number; name: string }
export interface CommentData {
  id: number;
  author: number;
  name: string;
  avatar: string;
  at: number;
  text: string;
  reply_to_name: string | null;
  parent: number | null;
  mentions: Mention[];
  mine: boolean;
  removable: boolean;
}

export type InboxKind = 'reply' | 'mention' | 'comment' | 'reaction' | 'won' | 'mayor';
export interface InboxItem {
  id: string;
  kind: InboxKind;
  at: number;
  unread: boolean;
  author?: number;
  name?: string;
  avatar?: string;
  meal?: number;
  dish?: string;
  photo?: string | null;
  comment?: number;
  text?: string;
  reaction?: ReactionKind;
  period?: Rubric;
}
export interface InboxData { items: InboxItem[]; fresh: string[]; error?: string }

export interface SettingsData {
  hide_rank: boolean;
  hide_stats: boolean;
  hide_kcal: boolean;
  push_won: boolean;
  push_replies: boolean;
  push_comments: boolean;
  push_reactions: boolean;
  push_streak: boolean;
}
export type Flag = keyof SettingsData;

export interface Me { id: number; name: string; avatar: string }
export interface Who { name: string; avatar: string }

export interface SessionState {
  eligible: 'ok' | 'not_subscribed' | 'telegram_down' | string;
  id: number;
  name?: string;
  avatar?: string;
  session?: string;
}

export interface Part { base: number; grams: number }
export interface Editing { id: number; parts: Part[]; note: string; busy: boolean; waiting: boolean; askNote: string }
export interface Saying {
  meal: number;
  replyTo: { id: number; author: number; name: string } | null;
  busy: boolean;
  note: string;
  start: string;
  text: string;
  caret: number;
  picked: Mention[];
}
export interface StoryState { people: StoryPerson[]; p: number; i: number; held: boolean; away: boolean }
export interface StoryPerson { id: number; name: string; avatar: string; streak: number | null; meals: number[]; at: number }
export interface ToastState { text: string; action: string; left: number; press: (() => void) | null; key: number }

export type PushState = 'checking' | 'on' | 'off' | 'busy' | 'denied' | 'install' | 'unsupported';
export type Phase = 'boot' | 'gate' | 'app';
