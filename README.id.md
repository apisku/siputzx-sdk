<div align="center">
<img src="https://raw.githubusercontent.com/apisku/.github/refs/heads/main/file_00000000294c62068c6013d845640f01%20(1).png" alt="Siputzx" width="300" />
</div>

# @sptzx/sdk

SDK Universal untuk semua API layanan Siputzx. Bekerja dengan lancar di Edge, Bun, dan Node.js.

## Apa itu Siputzx SDK?

Siputzx SDK adalah pustaka yang kuat dan serbaguna yang menyederhanakan integrasi berbagai layanan Siputzx ke dalam aplikasi Anda. Ini dirancang untuk menjadi SDK universal, yang berarti dapat digunakan di berbagai lingkungan JavaScript, termasuk sisi server (Node.js), platform komputasi tepi, dan runtime JavaScript modern seperti Bun.

SDK ini dibuat dengan TypeScript, memberikan keamanan tipe dan pelengkapan otomatis untuk meningkatkan pengalaman pengembangan. Ini secara dinamis menghasilkan klien API dari spesifikasi OpenAPI, memastikan bahwa SDK selalu up-to-date dengan perubahan API terbaru. Pendekatan ini menghilangkan kebutuhan untuk pembaruan manual dan mengurangi risiko perubahan yang dapat merusak.

Siputzx SDK menawarkan dua klien API utama:

*   **SiputzxAPI:** Klien komprehensif untuk layanan utama Siputzx. Ini mencakup fitur-fitur seperti rotasi server otomatis dan percobaan ulang, memastikan ketersediaan dan keandalan yang tinggi.
*   **BratAPI:** Klien khusus untuk layanan Brat, yang berfokus pada fungsionalitas terkait media.

Baik Anda sedang membangun aplikasi web, aplikasi seluler, atau layanan backend, Siputzx SDK menyediakan cara yang konsisten dan mudah untuk berinteraksi dengan ekosistem Siputzx.

---

<div align="center">

**Bahasa**
</br>
<a href="README.md"> Inggris </a>
<span> | </span>
<a href="README.id.md"> Indonesia </a>

</div>

---

<div align="center">

![NPM Version](https://img.shields.io/npm/v/@sptzx/sdk?style=for-the-badge)
![NPM Downloads](https://img.shields.io/npm/dt/@sptzx/sdk?style=for-the-badge)
![NPM License](https://img.shields.io/npm/l/@sptzx/sdk?style=for-the-badge)

</div>

---

## Instalasi

```bash
npm install @sptzx/sdk
```

## Penggunaan

### Contoh SiputzxAPI

```javascript
import { InitSiputzx, listSiputzxServices } from '@sptzx/sdk';

async function main() {
  // Inisialisasi SDK
  await InitSiputzx();

  // Daftar layanan yang tersedia
  const services = listSiputzxServices();
  console.log(services);
}

main();
```

### Contoh BratAPI

```javascript
import { InitBrat, listBratServices } from '@sptzx/sdk';

async function main() {
  // Inisialisasi SDK
  await InitBrat();

  // Daftar layanan yang tersedia
  const services = listBratServices();
  console.log(services);
}

main();
```

## Komunitas

Bergabunglah dengan komunitas kami untuk mendapatkan dukungan dan tetap up-to-date dengan berita terbaru.

*   **Saluran WhatsApp:** [https://whatsapp.com/channel/0029Vaq9pCUEawdzlDYdYF3p](https://whatsapp.com/channel/0029Vaq9pCUEawdzlDYdYF3p)
*   **Saluran Telegram:** [https://t.me/siputzxapi](https://t.me/siputzxapi)
*   **Grup WhatsApp:** [https://chat.whatsapp.com/K0Thkzw0iLgE6oWxopBQmA?mode=wwt](https://chat.whatsapp.com/K0Thkzw0iLgE6oWxopBQmA?mode=wwt)
*   **Server Discord:** [https://discord.gg/qWNtQMeB](https://discord.gg/qWNtQMeB)

## Dokumentasi

Untuk dokumentasi lengkap, silakan kunjungi [docs.siputzx.my.id](https://docs.siputzx.my.id).
