-- Preferências de idioma e moeda (padrão: português e real)
alter table public.profiles add column if not exists language text not null default 'pt' check (language in ('pt','en','es'));
alter table public.profiles add column if not exists currency text not null default 'BRL' check (currency in ('BRL','USD','EUR'));
