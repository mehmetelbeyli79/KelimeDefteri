-- Hafıza Defteri: Supabase SQL Editor'da bir kez çalıştırın.
create extension if not exists "pgcrypto";

create table if not exists public.vocabulary_words (
  id                  uuid primary key default gen_random_uuid(),
  english             text not null,
  turkish             text not null,
  unit                text not null default 'Genel',
  example_sentence    text,
  example_translation text,
  status              text not null default 'new'
                      check (status in ('new', 'learning', 'mastered')),
  mistake_count       integer not null default 0 check (mistake_count >= 0),
  consecutive_correct integer not null default 0 check (consecutive_correct >= 0),
  next_review_at      timestamptz not null default now(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists vocabulary_words_unit_idx    on public.vocabulary_words (unit);
create index if not exists vocabulary_words_status_idx  on public.vocabulary_words (status);
create index if not exists vocabulary_words_mistake_idx on public.vocabulary_words (mistake_count) where mistake_count > 0;

-- updated_at otomatik güncellensin
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists vocabulary_words_updated_at on public.vocabulary_words;
create trigger vocabulary_words_updated_at
  before update on public.vocabulary_words
  for each row execute function public.set_updated_at();

-- RLS açık, hiçbir politika yok: anon/authenticated anahtarlar tabloya erişemez.
-- Uygulama yalnızca sunucu tarafında service_role anahtarıyla bağlanır (RLS'i atlar).
alter table public.vocabulary_words enable row level security;

-- Yeni Supabase projelerinde tablolara API rolleri için otomatik yetki verilmez.
-- Yalnızca service_role'e yetki veriyoruz; anon/authenticated erişemez.
grant select, insert, update, delete on table public.vocabulary_words to service_role;

-- ------------------------------------------------------------------
-- Gramer Hata Defteri (Cümle & Soru Atölyesi)
-- Yanlış kurulan cümle yapıları; üst üste 2 doğru ile kayıt silinir.
-- ------------------------------------------------------------------
create table if not exists public.grammar_mistakes (
  id                  uuid primary key default gen_random_uuid(),
  exercise_key        text not null unique,
  topic               text not null
                      check (topic in ('to-be', 'have-got', 'can', 'wh-questions', 'like-present')),
  kind                text not null
                      check (kind in ('scramble', 'transform', 'gapfill', 'answer-match')),
  exercise            jsonb not null,
  mistake_count       integer not null default 1 check (mistake_count >= 0),
  consecutive_correct integer not null default 0 check (consecutive_correct >= 0),
  last_answer         text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists grammar_mistakes_topic_idx on public.grammar_mistakes (topic);

drop trigger if exists grammar_mistakes_updated_at on public.grammar_mistakes;
create trigger grammar_mistakes_updated_at
  before update on public.grammar_mistakes
  for each row execute function public.set_updated_at();

alter table public.grammar_mistakes enable row level security;
grant select, insert, update, delete on table public.grammar_mistakes to service_role;
