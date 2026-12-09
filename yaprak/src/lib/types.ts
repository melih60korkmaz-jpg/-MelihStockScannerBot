export type Book = {
  id: string; author_id: string; title: string; description: string; cover_url: string | null;
  sub?: { name: string } | null; category_id: number | null; subcategory_id: number | null; status: 'ongoing' | 'completed';
  visibility: 'draft' | 'published' | 'removed'; mature: boolean; age_rating?: 'all' | '13' | '16' | '18'; content_tags?: string[]; content_warning?: string | null; is_free: boolean;
  read_count: number; like_count: number; chapter_count: number; comment_count: number;
  rating_avg: number | null; rating_count?: number; published_at: string | null; created_at: string;
  long_description?: string; language?: string; series_id?: string | null; series_order?: number | null;
  profiles?: { username: string; display_name: string | null } | null;
  book_categories?: { name: string } | null;
};
export type Chapter = {
  id: string; book_id: string; position: number; title: string; content: string; word_count: number;
  status: 'draft' | 'scheduled' | 'published'; published_at: string | null; read_count: number; updated_at: string;
  summary?: string; writing_seconds?: number;
};
export type Profile = {
  id: string; username: string; display_name: string | null; bio: string | null; avatar_url: string | null;
};
export type Category = { id: number; parent_id: number | null; slug: string; name: string };
export type Comment = { id: string; user_id: string; body: string; is_spoiler?: boolean; pinned: boolean; created_at: string; profiles?: { username: string } | null };
