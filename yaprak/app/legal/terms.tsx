import React from 'react';
import { LegalDoc } from '../../src/components/LegalDoc';

export default function Terms() {
  return <LegalDoc title="Kullanım Koşulları" updated="8 Aralık 2026" sections={[
    { h: '1. Kabul', p: [ 'Sayfiye’yi kullanarak bu koşulları kabul etmiş olursunuz. Kullanım için en az 13 yaşında olmanız gerekir. 18 yaş üstü olarak işaretlenmiş içerikler olabilir.' ] },
    { h: '2. Hesabınız', p: [ 'Hesap bilgilerinizin doğruluğundan ve şifrenizin güvenliğinden siz sorumlusunuz. Hesabınızı başkasına devretmemelisiniz.' ] },
    { h: '3. İçeriğiniz', p: [
      'Yazdığınız içeriklerin hakları size aittir. Yayımladığınız içeriği, Sayfiye’de gösterilmesi, saklanması ve okurlara sunulması için gerekli ölçüde kullanmamıza izin verirsiniz.',
      'Başkasına ait eserleri izinsiz yayımlayamazsınız. Telif hakkı ihlallerini “Bildir” seçeneğiyle iletebilirsiniz.' ] },
    { h: '4. Yasaklı davranışlar', p: [
      'Nefret söylemi, taciz, tehdit, çocukları istismar eden içerik, yasa dışı içerik, spam, başkasının kimliğine bürünme ve platformun güvenliğini veya işleyişini bozmaya yönelik girişimler yasaktır.',
      'Uygunsuz içerik bildirilebilir; moderatörler içeriği kaldırabilir, hesabı kısıtlayabilir veya askıya alabilir.' ] },
    { h: '5. Mesajlar ve engelleme', p: [ 'Diğer kullanıcılarla mesajlaşabilir, istemediğiniz kullanıcıları engelleyebilirsiniz. Taciz amaçlı mesajlar hesabın askıya alınmasına neden olabilir.' ] },
    { h: '6. Hizmetin sunumu', p: [ 'Hizmeti olduğu gibi sunarız; kesintisiz veya hatasız çalışacağını garanti etmeyiz. Özellikleri değiştirebilir veya kaldırabiliriz.' ] },
    { h: '7. Hesabın sonlandırılması', p: [ 'Profil ekranından hesabınızı istediğiniz zaman silebilirsiniz. Koşulları ihlal eden hesaplar askıya alınabilir veya kapatılabilir.' ] },
    { h: '8. Değişiklikler ve iletişim', p: [ 'Koşullar güncellenebilir. Sayfiye’yi Melih Korkmaz işletir. Her türlü soru, şikâyet ve talep için mlhkrkmz6061@gmail.com adresine yazabilirsiniz.' ] },
  ]} />;
}
