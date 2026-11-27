export type UserRole = 'visitor' | 'member' | 'admin';

export interface MemberSessionData {
  member_id: string;
  member_name: string;
  group_id: string;
  group_name: string;
  accent_color: string;
  semester_id: string;
}

export interface SessionState {
  role: UserRole;
  user_id?: string;
  member?: MemberSessionData;
}

export interface Semester {
  id: string;
  name: string;
  engine: string;
  is_active: boolean;
  created_at: string;
}

export interface Group {
  id: string;
  semester_id: string;
  name: string;
  accent_color: string;
  created_at: string;
}

export interface Member {
  id: string;
  group_id: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface MemberWithCredential extends Member {
  member_credentials?: {
    access_code: string;
    auth_uid: string | null;
  } | null;
}

export interface GameThread {
  id: string;
  semester_id: string;
  initial_title: string;
  cover_url: string | null;
  created_at: string;
}

export interface WeeklyHandoff {
  id: string;
  thread_id: string;
  week_number: number;
  group_id: string;
  theme: string | null;
  is_theme_hidden: boolean;
  passed_to_group_id: string | null;
  project_file_url: string | null;
  external_url: string | null;
  file_format: string | null;
  allow_open_project: boolean;
  notes: string | null;
  submitted_at: string | null;
  created_at: string;
  group?: Pick<Group, 'id' | 'name' | 'accent_color'>;
  passed_to_group?: Pick<Group, 'id' | 'name' | 'accent_color'> | null;
}

export type PostCategory = 'gamejam' | 'release' | 'news';

export interface Post {
  id: string;
  semester_id: string | null;
  thread_id: string | null;
  author_member_id: string | null;
  is_admin: boolean;
  category: PostCategory;
  title: string;
  content: string;
  cover_url: string | null;
  external_link: string | null;
  event_date: string | null;
  created_at: string;
  author?: Pick<Member, 'id' | 'name' | 'group_id'> | null;
}

export interface Message {
  id: string;
  semester_id: string | null;
  sender_member_id: string | null;
  is_admin: boolean;
  recipient_group_id: string | null;
  recipient_member_id: string | null;
  recipient_is_admin: boolean;
  content: string;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: string;
  sender?: {
    id: string;
    name: string;
    group_id: string;
    group?: Pick<Group, 'id' | 'name' | 'accent_color'>;
  };
}