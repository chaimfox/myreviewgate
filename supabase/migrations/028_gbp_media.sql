-- Photos for Google posts and the profile gallery. Google fetches them by public URL, so the bucket is public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gbp-media', 'gbp-media', true, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;
