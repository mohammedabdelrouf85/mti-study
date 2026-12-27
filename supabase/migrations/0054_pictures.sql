-- Cartoon pictures: a student picks one of six. Who has not picked gets the one of their gender (b2 or g1),
-- and who never said boy or girl keeps the letter. Nothing old is overwritten: "drop column pic" undoes it.
alter table app.profiles add column pic text check (pic in ('b1', 'b2', 'b3', 'g1', 'g2', 'g3'));

create function public.set_picture(p_pic text) returns void language plpgsql security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  if p_pic is null or p_pic not in ('b1', 'b2', 'b3', 'g1', 'g2', 'g3') then raise exception 'bad_picture'; end if;
  update app.profiles set pic = p_pic where id = p.id;
end $$;

-- the pictures of the names on the screen, as they are shown to the caller. Only names that are asked for come back, never the list of students
create function public.pictures(p_names text[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles := app.me(); begin
  return coalesce((select jsonb_object_agg(v.n, x.pic)
    from (select id, username, name_state, coalesce(pic, case gender when 'm' then 'b2' when 'f' then 'g1' end) pic from app.profiles) x
    cross join lateral (values (app.shown(x.id, x.username, x.name_state, p.id)), (case when p.role = 'admin' then x.username end)) v(n)
    where x.pic is not null and v.n = any (p_names[1:500])), '{}'::jsonb);
end $$;

revoke all on function public.set_picture(text), public.pictures(text[]) from public, anon, authenticated;
grant execute on function public.set_picture(text), public.pictures(text[]) to authenticated;
