-- m42: şimdilik tek sohbet odası ("Genel Sohbet"); diğer resmi odalar silinmez, kapatılır (panelden yeniden açılabilir)
update public.chat_groups set status = 'closed' where is_room and official and name <> 'Genel Sohbet';
update public.chat_groups set description = 'Yaprak topluluğunun ortak sohbet odası. Kitaplar, okumalar ve her şey hakkında sohbet edebilirsin.'
  where is_room and official and name = 'Genel Sohbet';
