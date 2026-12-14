# Shop product feeds

Poosha shows shop products only from authorised feeds or pages a shop's robots.txt allows. Prices and stock are shown as the shop listed them, with the date. Nothing is invented.

## Feed format

Put one file per shop at `apps/api/catalog/<shop>.json`. The folder is git-ignored. The API reloads it when the file changes.

```json
{
  "shop": "digikala", "label": "دیجی‌کالا", "source": "authorised feed", "collectedAt": "۲۳ آذر ۱۴۰۵",
  "products": [{
    "id": "dkp-123", "shop": "digikala", "shopLabel": "دیجی‌کالا", "url": "https://…", "title": "پیراهن مردانه سرمه‌ای",
    "image": "https://…", "brand": "…", "brandSlug": "…", "priceOriginal": 1200000, "priceFinal": 990000, "discount": 17,
    "available": true, "category": "top", "color": "navy", "occasions": ["daily", "work"], "styles": ["مینیمال"], "collectedAt": "۲۳ آذر ۱۴۰۵"
  }]
}
```

`category`, `color`, `occasions` and `styles` can be filled from the title with `tagProduct` in `@poosha/core/shop`. Drop items it can't tag rather than guessing.

## Request to send to a shop (draft; the maintainer sends it)

> سلام. ما «پوشا» را می‌سازیم؛ یک کمد لباس دیجیتال فارسی که به کاربر نشان می‌دهد کدام محصول با لباس‌هایی که دارد ست می‌شود و لینک خرید را به فروشگاه می‌دهد.
> درخواست ما یک فید محصول مجاز برای پوشاک، کفش و کیف است (CSV، JSON یا XML) با: شناسه، عنوان، لینک، تصویر، برند، قیمت، قیمت با تخفیف، موجودی و رنگ. اگر برنامه همکاری در فروش (affiliate) دارید، لینک‌ها را با آن می‌سازیم.
> فقط داده‌هایی که اجازه دهید نمایش داده می‌شود، همراه نام فروشگاه و تاریخ به‌روزرسانی، و هر زمان بخواهید حذف می‌شود.

## Status, 2026-12-14

- **Modiseh:** 229 shoes and bags were collected from category pages allowed by robots.txt (`scripts/crawl-modiseh.mjs`). Clothing pages are behind a CDN bot check, which we do not get around. Needs a feed.
- **Digikala:** the sitemaps list product titles and links, but product pages load their data in the browser from a private API. Needs a feed.
