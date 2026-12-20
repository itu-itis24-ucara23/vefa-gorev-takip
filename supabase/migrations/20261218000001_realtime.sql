-- Board'un canlı güncellenmesi için Supabase Realtime yayını.
-- postgres_changes olayları abonenin RLS yetkisine göre süzülür; istemci bir değişiklik
-- duyduğunda veriyi sunucudan (yine RLS altında) yeniden çeker.
alter publication supabase_realtime add table public.tasks, public.task_assignees, public.task_tags;
