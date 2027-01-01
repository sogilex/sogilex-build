-- 046: done-for-you plans match the prices on sogilex.com (decided 2026-12-20): $249 setup + $49 a month,
-- marketing + $99 a month, a year for the price of 10 months. dfy_menu is left as it is.
update public.plans set name = 'Done for you', month_cents = 4900, year_cents = 49000, setup_cents = 24900,
  blurb = 'A one-page website we design and keep up to date, with your menu included if you serve food.'
  where id = 'dfy_site';
update public.plans set name = 'Done for you + marketing', month_cents = 14800, year_cents = 148000, setup_cents = 24900,
  blurb = 'Everything in Done for you, plus 4 social posts and 1 flyer a month, made for you.'
  where id = 'dfy_all';
