-- Both deployments of the minute job have the same two image deletes,
-- but different banner/Instant cleanup. Preserve the installed variant.
do $migration$
declare
  original text := pg_get_functiondef('bkcho.prune_images()'::regprocedure);
  post_delete text := $p$delete from bkcho.moments p using bkcho.media m where p.post->>'pic'='/api/media/'||m.id and m.created<=cutoff;$p$;
  picture_delete text := 'and not exists(select 1 from bkcho.plans where image=m.id);';
  revised text;
begin
  if position('/* keep_highlights */' in original)>0 then return; end if;
  if position(post_delete in original)=0 or position(picture_delete in original)=0 then
    raise exception 'Unexpected media expiry definition';
  end if;
  revised := replace(original, post_delete, left(post_delete,-1) || ' and not p.highlighted and p.created<=cutoff;');
  revised := replace(revised, picture_delete, left(picture_delete,-1) || $guard$
   /* keep_highlights */
   and not exists (select 1 from bkcho.moments h
                     where h.owner=m.owner and h.post->>'pic'='/api/media/'||m.id
                       and (h.highlighted or h.created>cutoff));$guard$);
  execute revised;
end $migration$;
