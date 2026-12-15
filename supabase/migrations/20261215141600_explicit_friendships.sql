-- Keep all existing friendships. New ones require explicit acceptance.
alter table bkcho.conversations disable trigger connect_friends;
