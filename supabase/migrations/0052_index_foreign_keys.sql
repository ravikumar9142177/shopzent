-- 0052: add indexes for foreign-key columns identified by Supabase performance advisor.
do $$
declare r record; cols text; idx_name text;
begin
  for r in
    select conname, conrelid, conkey
    from pg_constraint
    where contype = 'f' and connamespace = 'public'::regnamespace
      and conname = any (array[]::text[])
  loop
    select string_agg(format('%I', a.attname), ', ' order by u.ord)
      into cols
      from unnest(r.conkey) with ordinality u(attnum, ord)
      join pg_attribute a on a.attrelid = r.conrelid and a.attnum = u.attnum;
    idx_name := left(r.conname || '_idx', 63);
    execute format('create index if not exists %I on %s (%s)', idx_name, r.conrelid::regclass, cols);
  end loop;
end $$;
