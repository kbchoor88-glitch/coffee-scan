# حبتين بن · xBloom (CoffeeScan)
تطبيق أندرويد: صوّر كيس القهوة ← يقرا المعلومات ← يطلع وصفة xBloom Studio (حار/بارد) ← احفظها أو افتح تطبيق xBloom.

- القراءة المحلية: Google ML Kit (بدون إنترنت، يقرا الإنجليزي).
- قراءة ذكية اختيارية: Claude أو Gemini (حط المفتاح من الإعدادات).
- البناء: GitHub Actions يبني `CoffeeScan.apk` تلقائياً مع كل push (تبويب Releases).
- التوقيع: المفتاح محفوظ في GitHub Secrets (`SIGNING_KEYSTORE_B64` و `SIGNING_PASSWORD`) ومو موجود في المستودع.
