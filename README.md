# ⚡ GPU Manager for Debian Linux

Modern, hafif ve tam kapsamlı bir Linux (Debian tabanlı) NVIDIA GPU izleme ve fan yönetim aracıdır. `nvidia-smi` ve `nvidia-settings` altyapısını kullanarak kendi özel masaüstü penceresinde çalışır.

![GPU Manager Screenshot](./.github/screenshot.png) _(Örnek bir ekran görüntüsünü buraya ekleyebilirsiniz)_

## ✨ Özellikler

- **Masaüstü Uygulaması Deneyimi:** Herhangi bir tarayıcı kullanmanıza gerek kalmadan doğrudan kendi bağımsız penceresinde açılır. Uygulamalar (Applications) menüsünden kolayca erişilebilir.
- **Gerçek Zamanlı İzleme:** VRAM tüketimi, güç kullanımı, GPU çekirdek sıcaklığı, PCIe Gen bilgisi ve bellek saat hızlarını canlı takip edin.
- **GPU Fan Kontrolü:** İster otomatik (Auto) modda bırakın, isterseniz de ekrandaki kaydırma çubuğu (slider) üzerinden %0 - %100 arasında manuel olarak fan hızınızı yönetin.
- **Süreç (Process) Yönetimi:** GPU'yu meşgul eden hangi sürecin ne kadar bellek kullandığını listeler. İhtiyacınız olmayan süreçleri tek tıklamayla sonlandırabilirsiniz (Kill).
- **Canlı Performans Grafikleri:** GPU, VRAM ve Sıcaklık metriklerini bir arada gösteren hareketli performans geçmişi grafiği.
- **Kişiselleştirilebilir Yenileme Hızı:** Panelden güncelleme aralığını 1 ile 10 saniye arasında saniyelik güncelleyebilirsiniz.

## 🚀 Kurulum

### 1. Sistem Gereksinimleri

Uygulamanın eksiksiz çalışabilmesi için sisteminizde aşağıdaki komutların bulunması gereklidir:

- Python 3.x
- `nvidia-smi` (Standart NVIDIA sürücü paketinde gelir)
- `nvidia-settings` (Fan kontrolü için gereklidir)
- Chrome / Chromium (Native pencere modunu renderlamak için kullanılır)

### 2. Dosyaları İndirme

```bash
git clone https://github.com/suleymantaha/gpu-manager-debian-linux.git
cd gpu-manager-debian-linux
```

### 3. Masaüstü Kısayolu Yaratma (Önerilen)

Sisteme entegre çift tıklanabilen simgeyi kurmak için şu betiği çalıştırın:

```bash
chmod +x install_desktop.sh
./install_desktop.sh
```

Kurulum tamamlandıktan sonra sisteminizin "Uygulamalar" (veya "Activities" / "Dock") menüsünden **GPU Manager** yazarak uygulamayı başlatabilirsiniz.

---

## 🛠 Teknik Detaylar

- **Backend:** `server.py` (Standart Python HTTP Sunucusu, harici kütüphane gerektirmez)
- **Frontend:** Vanilla HTML, CSS (`style.css`), JavaScript (`app.js`) ve Chart.js (Grafikler için CDN üzerinden çekilir)
- **Masaüstü Başlatıcı:** `desktop_app.py` (Chrome'u "App Mode" ile başlatarak UI sekme kalabalığı olmadan sarmalar)

### Backend API'leri:

- `GET /api/gpus` - GPU listesini ve metriklerini getirir
- `GET /api/processes` - Aktif uygulamaların PID ve VRAM tüketimlerini döndürür
- `POST /api/kill/<PID>` - İlgili ID'ye sahip süreci öldürür
- `POST /api/gpu/<ID>/fan` - JSON formatında `{mode: "auto"|"manual", speed: %1-100}` verisiyle fan hızını değiştirir

---

## 👨‍💻 Emeği Geçenler

- **Süleyman Taha** - Proje geliştiricisi

## 📄 Lisans

Bu proje açık kaynaklı olarak geliştirilmiştir ve kişisel kullanıma açıktır. Sistem araçlarında değişiklik (özellikle fan kontrolü ve kill işlemleri) yaparken lütfen dikkatli olun.
