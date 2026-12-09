import React from 'react';
import { LegalDoc } from '../../src/components/LegalDoc';

export default function Privacy() {
  return <LegalDoc title="Gizlilik Politikası" updated="8 Aralık 2026" sections={[
    { h: 'Veri sorumlusu', p: [ 'Kişisel verileriniz, 6698 sayılı KVKK kapsamında veri sorumlusu sıfatıyla Melih Korkmaz tarafından işlenir. İletişim: mlhkrkmz6061@gmail.com' ] },
    { h: '1. Hangi verileri topluyoruz?', p: [
      'Hesap verileri: e-posta adresi, kullanıcı adı, doğum tarihi (yalnızca yaş sınırını denetlemek için), görünen ad, profil fotoğrafı ve hakkımda metni.',
      'İçerik verileri: yazdığınız kitaplar, bölümler, kapak görselleri, yorumlar, mesajlar, kulüp gönderileri, raflarınız, notlarınız ve vurgularınız.',
      'Kullanım verileri: okuma ilerlemeniz, okuma süreniz, beğenileriniz, takipleriniz ve bildirimleriniz. Bu veriler uygulamanın çalışması, öneriler ve istatistikler için kullanılır.' ] },
    { h: '2. Verileri ne için kullanıyoruz?', p: [
      'Hesabınızı yönetmek, içerik yayımlamanızı ve okumanızı sağlamak, size kişisel öneriler ve istatistikler göstermek, bildirim ve mesajlaşma sunmak, kötüye kullanımı ve spam’i önlemek.',
      'Verilerinizi reklam amacıyla üçüncü taraflara satmıyoruz ve reklam takibi yapmıyoruz.' ] },
    { h: '3. Kimler görebilir?', p: [
      'Yayımladığınız kitaplar, yorumlarınız, kullanıcı adınız ve profil fotoğrafınız herkese açıktır. “Özel profil” seçeneğini açarsanız hakkımda metniniz ve takip listeleriniz yalnızca takipçilerinize görünür.',
      'Doğum tarihiniz, e-postanız, notlarınız, okuma geçmişiniz ve mesajlarınız başkalarına gösterilmez; mesajlarınızı yalnızca gönderen ve alıcı okuyabilir. Moderatörler yalnızca bildirilen içerikleri inceler.' ] },
    { h: '4. Verilerin saklandığı yer', p: [
      'Veriler, altyapı hizmeti sağlayıcımız Supabase üzerinde barındırılan bir veritabanında ve dosya depolamada saklanır. Sağlayıcı verileri bizim adımıza işler. Saklama konumu ve aktarım ayrıntıları yayın öncesinde bu metne eklenecektir.' ] },
    { h: '5. Saklama ve silme', p: [
      'Verilerinizi hesabınız açık olduğu sürece saklarız. Profil ekranındaki “Hesabımı sil” seçeneğiyle hesabınızı ve ona bağlı tüm verilerinizi (kitaplar, yorumlar, mesajlar, raflar, notlar, yüklediğiniz görseller) kalıcı olarak silebilirsiniz; bu işlem geri alınamaz.' ] },
    { h: '6. Haklarınız', p: [
      'Verilerinize erişme, düzeltme (profil ekranından), silme ve işlenmesine itiraz etme haklarına sahipsiniz. 6698 sayılı KVKK kapsamındaki diğer talepleriniz için mlhkrkmz6061@gmail.com adresine yazabilirsiniz.' ] },
    { h: '7. Çocukların gizliliği', p: [ 'Sayfiye’yi kullanmak için en az 13 yaşında olmanız gerekir. Daha küçük olduğu anlaşılan hesaplar kapatılabilir.' ] },
    { h: '8. Değişiklikler', p: [ 'Bu politika güncellenebilir; önemli değişiklikleri uygulama içinde duyururuz.' ] },
  ]} />;
}
