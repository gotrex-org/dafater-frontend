/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  // صفحات البرنامج ما تتحفظش في البراوزر: بعد الخروج، زرار الرجوع ما يعرضش نسخة قديمة
  // من شاشة المستخدم السابق. ملفات _next/static متسمّية بالـ hash فبتفضل متكاشة عادي.
  async headers() {
    return [
      {
        source: '/((?!_next/static|_next/image|favicon).*)',
        headers: [{ key: 'Cache-Control', value: 'no-store, max-age=0' }],
      },
    ];
  },
};

module.exports = nextConfig;
