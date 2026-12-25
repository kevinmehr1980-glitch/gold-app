/* تبدیل ارقام فارسی/عربی و پارس کردن اعداد — بدون وابستگی برای تست در Node */

export const fa = s => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

export const unfa = s => String(s)
  .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[,،٬.\s%٪]/g, '').replace(/٫/g, '.');
