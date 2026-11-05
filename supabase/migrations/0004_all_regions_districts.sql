-- 0004_all_regions_districts.sql
-- Adds the districts for Central, Eastern, Northern and Western regions.
-- Safe to run more than once: existing rows are skipped.
-- Verify the full list against the latest UBOS publication, as districts are created over time.

insert into public.districts (region_id, name)
select r.id, d.name
from public.regions r
join (values
  -- Central
  ('Central', 'Buikwe'), ('Central', 'Bukomansimbi'), ('Central', 'Butambala'),
  ('Central', 'Buvuma'), ('Central', 'Gomba'), ('Central', 'Kalangala'),
  ('Central', 'Kalungu'), ('Central', 'Kampala'), ('Central', 'Kassanda'),
  ('Central', 'Kayunga'), ('Central', 'Kiboga'), ('Central', 'Kyankwanzi'),
  ('Central', 'Luwero'), ('Central', 'Lwengo'), ('Central', 'Lyantonde'),
  ('Central', 'Masaka'), ('Central', 'Mityana'), ('Central', 'Mpigi'),
  ('Central', 'Mubende'), ('Central', 'Mukono'), ('Central', 'Nakaseke'),
  ('Central', 'Nakasongola'), ('Central', 'Rakai'), ('Central', 'Sembabule'),
  ('Central', 'Wakiso'),
  -- Eastern
  ('Eastern', 'Amuria'), ('Eastern', 'Bugiri'), ('Eastern', 'Bududa'),
  ('Eastern', 'Bukedea'), ('Eastern', 'Bukwo'), ('Eastern', 'Bulambuli'),
  ('Eastern', 'Busia'), ('Eastern', 'Butaleja'), ('Eastern', 'Budaka'),
  ('Eastern', 'Buyende'), ('Eastern', 'Iganga'), ('Eastern', 'Jinja'),
  ('Eastern', 'Kaberamaido'), ('Eastern', 'Kaliro'), ('Eastern', 'Kamuli'),
  ('Eastern', 'Kapchorwa'), ('Eastern', 'Kapelebyong'), ('Eastern', 'Katakwi'),
  ('Eastern', 'Kibuku'), ('Eastern', 'Kween'), ('Eastern', 'Kumi'),
  ('Eastern', 'Luuka'), ('Eastern', 'Manafwa'), ('Eastern', 'Mayuge'),
  ('Eastern', 'Mbale'), ('Eastern', 'Namayingo'), ('Eastern', 'Namisindwa'),
  ('Eastern', 'Namutumba'), ('Eastern', 'Ngora'), ('Eastern', 'Pallisa'),
  ('Eastern', 'Serere'), ('Eastern', 'Sironko'), ('Eastern', 'Soroti'),
  ('Eastern', 'Tororo'),
  -- Northern
  ('Northern', 'Abim'), ('Northern', 'Adjumani'), ('Northern', 'Agago'),
  ('Northern', 'Alebtong'), ('Northern', 'Amolatar'), ('Northern', 'Amudat'),
  ('Northern', 'Amuru'), ('Northern', 'Apac'), ('Northern', 'Arua'),
  ('Northern', 'Dokolo'), ('Northern', 'Gulu'), ('Northern', 'Kaabong'),
  ('Northern', 'Kitgum'), ('Northern', 'Koboko'), ('Northern', 'Kole'),
  ('Northern', 'Kotido'), ('Northern', 'Kwania'), ('Northern', 'Lamwo'),
  ('Northern', 'Lira'), ('Northern', 'Madi-Okollo'), ('Northern', 'Maracha'),
  ('Northern', 'Moroto'), ('Northern', 'Moyo'), ('Northern', 'Nakapiripirit'),
  ('Northern', 'Napak'), ('Northern', 'Nebbi'), ('Northern', 'Nwoya'),
  ('Northern', 'Obongi'), ('Northern', 'Omoro'), ('Northern', 'Otuke'),
  ('Northern', 'Oyam'), ('Northern', 'Pader'), ('Northern', 'Pakwach'),
  ('Northern', 'Terego'), ('Northern', 'Yumbe'), ('Northern', 'Zombo'),
  -- Western
  ('Western', 'Buhweju'), ('Western', 'Buliisa'), ('Western', 'Bundibugyo'),
  ('Western', 'Bunyangabu'), ('Western', 'Bushenyi'), ('Western', 'Hoima'),
  ('Western', 'Ibanda'), ('Western', 'Isingiro'), ('Western', 'Kabale'),
  ('Western', 'Kabarole'), ('Western', 'Kagadi'), ('Western', 'Kakumiro'),
  ('Western', 'Kamwenge'), ('Western', 'Kanungu'), ('Western', 'Kasese'),
  ('Western', 'Kazo'), ('Western', 'Kibaale'), ('Western', 'Kikuube'),
  ('Western', 'Kiruhura'), ('Western', 'Kiryandongo'), ('Western', 'Kisoro'),
  ('Western', 'Kitagwenda'), ('Western', 'Kyegegwa'), ('Western', 'Kyenjojo'),
  ('Western', 'Masindi'), ('Western', 'Mbarara'), ('Western', 'Mitooma'),
  ('Western', 'Ntoroko'), ('Western', 'Ntungamo'), ('Western', 'Rubanda'),
  ('Western', 'Rubirizi'), ('Western', 'Rukiga'), ('Western', 'Rukungiri'),
  ('Western', 'Rwampara'), ('Western', 'Sheema')
) d(region_name, name) on d.region_name = r.name
on conflict (region_id, name) do nothing;