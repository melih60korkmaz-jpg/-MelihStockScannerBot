-- Kovayı özel yap: artık yalnızca imzalı bağlantıyla (ve görünürlük kuralıyla) erişilir.
update storage.buckets set public = false where id = 'post-images';
