-- 047: the menu-only plan ($149 + $25) is no longer offered; the menu is included in Done for you (owner, 2027-01-01).
-- Hidden, not deleted. To offer it again: set public = true.
update public.plans set public = false where id = 'dfy_menu';
