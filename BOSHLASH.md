# SmartStock bilan ishlash

## Windows’da ochish

1. SmartStock-Source.zip ustiga o‘ng tugma bilan bosing. **Extract All** orqali alohida papkaga chiqaring.
2. **SmartStock.html** faylini ikki marta bosing. Agar matn muharriri ochilsa, o‘ng tugma orqali **Open with → Chrome** yoki **Edge** ni tanlang.
3. Tepada **EN** ko‘rsatilgan bo‘lsa, uni bosib o‘zbek tiliga o‘ting. Sozlamalarda ismingizni va ranglar rejimini o‘zgartira olasiz.

## VS Code’da ochish

**File → Open Folder** orqali SmartStock.html va run.py joylashgan papkani oching. **Terminal → New Terminal** orqali PowerShell’ni ishga tushiring.

```powershell
Start-Process .\SmartStock.html
```

Python 3.12 o‘rnatilgan bo‘lsa, manba kodiga o‘zgartirish kiritgandan keyin quyidagi buyruq orqali HTML faylini qayta yig‘ib oching.

```powershell
py -3.12 run.py --build
```

Asosiy versiyaga pip ham, .venv ham kerak emas. Brauzerda eski sahifa ochiq qolsa, uni yangilang.

## Bir daqiqalik namoyish

1. **Bosh sahifa**da 7, 14 yoki 28 kunlik savdo prognozini tanlang. Grafik nuqtasi ustiga sichqonchani olib boring. Pastdagi sanalar yetti kunlik davr oxirini bildiradi.
2. **Tanqislik sanalari** ro‘yxatida Ruby Alarm Clock’ni tanlang. Hozirgi qoldiq 56 dona. Uni 5000 ga o‘zgartiring. Dastur xarid miqdorini qayta hisoblaydi. Namuna o‘zgarmasligi uchun **Bekor qilish**ni bosing.
3. **Prognozlar**da mahsulotni tanlang. **Kunlik** orqali har kun uchun taxmin va xato oralig‘ini ko‘ring. CSV eksportida alohida mahsulotlar bo‘yicha kunlik prognoz saqlanadi.
4. **Prognoz sinovi**da avvalgi davr prognozini o‘sha paytdagi haqiqiy savdo bilan solishtiring. WAPE qancha kichik bo‘lsa, xato shuncha kam. 0 ta savdoda bu ko‘rsatkich aniqlanmaydi.
5. **Buyurtma rejasi**da **CSV olish** tugmasini bosing. Buyurtma hech kimga avtomatik yuborilmaydi.

## O‘z savdongizni hisoblash

**Savdo yuklash → CSV namunasini olish** orqali misol faylini oling. Undagi qatorlarni o‘zingizning tarixingiz bilan almashtiring. CSV (UTF-8) yoki Excel (.xlsx) faylining birinchi varag‘idan foydalaning. Ustun nomlari birinchi qatorda bo‘lsin.

| Ustun | Qiymat |
|---|---|
| date | Sana, masalan 2026-12-15 |
| sku | Doimiy mahsulot kodi, masalan CHOY-250 |
| units | Sotilgan dona. 0 ham mumkin. Kasr va manfiy son qabul qilinmaydi |
| name | Ixtiyoriy mahsulot nomi |
| stock | Fayldagi eng oxirgi sana yakunidagi haqiqiy qoldiq. Noma’lum bo‘lsa bo‘sh qoldiring |
| incoming | Oldin buyurtma qilingan, yo‘ldagi dona. Yetkazish muddati tugagach keladi deb olinadi |
| lead | Yetkazish uchun 1–21 kun. Berilmasa 5 kun |
| pack | Bir qadoqdagi dona. Berilmasa 1 |

Har mahsulot uchun kamida 42 kalendar kun va kamida 28 kun oralig‘idagi 7 ta yozilgan sana bo‘lsin. Amalda 90 kun yoki ko‘proq uzluksiz tarix foydali. Har bir sana uchun to‘liq savdoni kiriting. Bir kundagi bir xil mahsulot qatorlari qo‘shiladi. Qaytarilgan tovarlarni alohida hisoblang. Qoldiqni sotuvga qo‘shmang.

Mahsulotning birinchi yozuvidan faylning oxirgi sanasigacha yo‘q kunlar 0 deb olinadi. Ma’lumot yo‘qolgan kunlarni oldin tekshiring. Tovar tugagani uchun sotilmagan miqdor modelga ko‘rinmaydi. Oxirgi kun savdosiz bo‘lsa, 0 bilan ham shu sanani kiriting. Prognoz shu sanadan keyingi kundan boshlanadi.

Yuklashdan oldin faylni tekshiring. Qoldiq kiritilmagan bo‘lsa, **Ombor**dan mahsulotni bosib to‘ldiring. Yetib kelishidan oldin mahsulot tugasa, yetkazib beruvchidan tezroq jo‘natishni so‘rang.

Hisoblar shu brauzerda bajariladi. Bir vaqtning o‘zida bitta shaxsiy import va bitta tarixiy namuna saqlanadi. Yangi import tasdiqlansa avvalgisi almashtiriladi. Faylni boshqa joyga ko‘chirish, brauzer ma’lumotlarini tozalash yoki maxfiy oynani yopish saqlangan nusxani yo‘qotishi mumkin. Asl jadvalni va hisobotlarni alohida saqlang. Umumiy kompyuterda ishlagach **Savdo tarixi**dan yuklangan nusxani o‘chiring.
