/* ============================================================
   إعدادات التجربة — عدّل النصوص والأسعار ومسارات الصور من هنا
   ============================================================ */
window.CONFIG = {
  promoCode: 'B7',
  cashbackMsg: 'سيتم إضافة 1.00 ر.س إلى محفظتك',  // الرسالة تحت خانة الكوبون بعد التطبيق
  city: 'الرياض',
  currency: 'ر.س.',
  deliveryFee: 15.00,           // رسوم التوصيل (حسب لقطة التطبيق)
  jahezUrl: 'https://apps.apple.com/app/id1137352156',
  splashAnimMs: 2430,           // طول حركة الافتتاحية = طول التسجيل
  splashMs: 2200,               // مدة الافتتاحية (حسب التسجيل: 2.4 ث مع التلاشي)
  splashJFraction: 0.32,        // نسبة عرض حرف J من عرض الشعار — اضبطها بعد إضافة ملف الشعار
  waitingSeconds: 7,            // مدة انتظار قبول المطعم
  placeholderCallMs: 7000,      // مدة المكالمة المؤقتة قبل وصول التسجيل الحقيقي

  assets: {
    splashAnim: 'assets/brand/jahez-splash.webp',  // حركة الافتتاحية (من التسجيل المرجعي)
    driverAvatar: 'assets/brand/driver-avatar.jpg',  // صورة مندوب جاهز في شاشة الاتصال
    logo: 'assets/brand/jahez-logo.png',          // شعار جاهز الأبيض (خلفية شفافة)
    callAudio: 'assets/audio/abunooh-call.mp3',   // تسجيل أبو نوح
    iphone: 'assets/prizes/iphone18-burgundy.png' // صورة الآيفون البرغندي المرجعية
  },

  // الإضافات (مثال قابل للتعديل): السعر يُضاف لكل وحدة
  defaultAddons: [
    { id: 'sauce', name: 'صوص إضافي', price: 2.00 },
    { id: 'fries', name: 'بطاطس إضافية', price: 6.00 },
    { id: 'drink', name: 'مشروب غازي', price: 5.00 }
  ],

  restaurants: [
    {
      id: 'shawarma-classic',
      name: 'شاورما كلاسك',
      cuisine: 'شاورما · وجبات سريعة',
      logo: 'assets/restaurants/shawarma-classic.jpg',
      cover: 'assets/meals/saroukh-abraj.jpg',
      eta: '25-35',
      tags: ['power', 'shawarma'],
      sections: [
        {
          title: 'شاورما كلاسك X باور',
          meals: [
            {
              id: 'saroukh-abraj',
              name: 'بوكس صاروخ الأبراج',
              price: 39.00,
              desc: 'بوكس تيم الأبراج المميز، صاروخ الشاورما بوصفة الشيف إبراهيم ولمسة خاصة من فريق الأبراج.',
              image: 'assets/meals/saroukh-abraj.jpg',
              // نفس خيارات الوجبة في التطبيق
              optionGroups: [
                { id: 'drinks', title: 'مشروبات كلاسك.', type: 'single', options: [
                  { id: 'mdew', name: 'ماونتن ديو', price: 6.00 },
                  { id: '7up', name: '7 اب', price: 6.00 },
                  { id: 'pepsi', name: 'بيبسي', price: 6.00 },
                  { id: 'pepsi-diet', name: 'بيبسي دايت', price: 6.00 }
                ]},
                { id: 'spicy-fries', title: 'بطاطس سبايسي.', type: 'multi', options: [
                  { id: 'fries-spicy', name: 'بطاطس سبايسي', price: 2.00 }
                ]},
                { id: 'sarukh-adds', title: 'اضافات الصاروخ', type: 'multi', options: [
                  { id: 'no-spicy-sauce', name: 'بدون صوص سبايسي', price: 0 }
                ]}
              ]
            }
          ]
        }
      ]
    },
    {
      id: 'burgerizzr',
      name: 'برغرايززر',
      nameEn: 'Burgerizzr',
      cuisine: 'برغر · وجبات سريعة',
      logo: 'assets/restaurants/burgerizzr.jpg',
      cover: 'assets/meals/zinger-shoung.jpg',
      eta: '20-30',
      tags: ['power', 'burger'],
      sections: [
        {
          title: 'برغرايززر X باور',
          meals: [
            {
              id: 'zinger-shoung',
              name: 'بوكس زنجر شونق',
              price: 43.00,
              desc: 'الساندوتش اللي يطلبه أبو شايع بنفسه! دجاج فريش مع البطاطس والصوصات.',
              image: 'assets/meals/zinger-shoung.jpg',
              // نفس خيارات الوجبة في التطبيق (required = مطلوب، def = الاختيار الافتراضي)
              optionGroups: [
                { id: 'box-type', title: 'نوع البوكس', type: 'single', required: true, def: 'zs-sandwich', options: [
                  { id: 'zs-sandwich', name: 'زنجر شونق ساندوتش', price: 0 }
                ]},
                { id: 'size', title: 'اختر الحجم', type: 'single', required: true, def: 'drink-regular', options: [
                  { id: 'drink-regular', name: 'مشروب عادي', price: 0 },
                  { id: 'drink-large', name: 'مشروب كبير', price: 0 }
                ]},
                { id: 'fries-type', title: 'نوع البطاطس', type: 'single', required: true, def: 'skin-fries', options: [
                  { id: 'skin-fries', name: 'سكن فرايز', price: 0 },
                  { id: 'regular-fries', name: 'بطاطس العادي', price: 0 },
                  { id: 'curly-fries', name: 'كيرلي فرايز', price: 2.00 }
                ]},
                { id: 'drink-type', title: 'نوع المشروب', type: 'single', required: true, def: 'no-drink', options: [
                  { id: 'no-drink', name: 'بدون مشروب', price: 0 },
                  { id: 'coca-cola', name: 'كوكاكولا', price: 6.00 },
                  { id: 'sprite', name: 'سبرايت', price: 6.00 },
                  { id: 'fanta', name: 'فانتا', price: 6.00 },
                  { id: 'sprite-zero', name: 'سبرايت زيرو', price: 6.00 },
                  { id: 'coca-cola-zero', name: 'كوكاكولا زيرو', price: 6.00 }
                ]},
                { id: 'laugh', title: 'حق الضحك', type: 'single', required: true, def: 'no-need', options: [
                  { id: 'no-need', name: 'ما يحتاج', price: 0 },
                  { id: 'one-strip', name: 'حبة تشكن ستريبس', price: 2.00 },
                  { id: 'two-strips', name: 'حبتين تشكن ستريبس', price: 4.00 },
                  { id: 'double-fryzzr', name: 'دبل دبل فرايززر', price: 13.00 }
                ]},
                { id: 'base', title: 'زنجر شونق ساندوتش - بوكس شونق- المكونات الأساسية', type: 'multi', style: 'check', max: 5, options: [
                  { id: 'no-lettuce', name: 'بدون خس', price: 0 },
                  { id: 'no-cheese', name: 'بدون شريحة جبن', price: 0 },
                  { id: 'no-ketchup', name: 'بدون كتشب', price: 0 },
                  { id: 'no-mayo', name: 'بدون مايونيز', price: 0 },
                  { id: 'no-tomato', name: 'بدون بطاطس', price: 0 }
                ]},
                { id: 'special', title: 'زنجر شونق ساندوتش - بوكس شونق- الخيارات الخاصة', type: 'multi', options: [
                  { id: 'add-cheese', name: 'إضافة شريحة جبن', price: 2.00 }
                ]}
              ]
            },
            {
              id: 'sireh-box',
              name: 'سيريه بوكس',
              price: 49.00,
              desc: 'بابتكار وشطحة مجرم قيمز وكمستكا، حولنا السيريه إلى برغر!',
              image: 'assets/meals/sireh-box.jpg',
              optionGroups: [
                { id: 'burger-type', title: 'نوع البرغر', type: 'single', required: true, def: 'sireh-recipe', options: [
                  { id: 'sireh-recipe', name: 'سيريه بوكس بوصفه مجرم و كمستكا', price: 0 }
                ]},
                { id: 'fries-type', title: 'نوع البطاطس', type: 'single', required: true, def: 'premium-fries', options: [
                  { id: 'premium-fries', name: 'بريميوم فرايز', price: 0 },
                  { id: 'curly-fries', name: 'كيرلي فرايز', price: 2.00 },
                  { id: 'chips', name: 'شيبس', price: 2.00 }
                ]},
                { id: 'drink', title: 'اضف مشروب', type: 'single', required: true, def: 'no-drink', options: [
                  { id: 'no-drink', name: 'بدون مشروب', price: 0 },
                  { id: 'coca-cola', name: 'كوكاكولا', price: 6.00 },
                  { id: 'sprite', name: 'سبرايت', price: 6.00 },
                  { id: 'fanta', name: 'فانتا', price: 6.00 },
                  { id: 'sprite-zero', name: 'سبرايت زيرو', price: 6.00 },
                  { id: 'coca-cola-zero', name: 'كوكاكولا زيرو', price: 6.00 },
                  { id: 'coca-cola-l', name: 'كوكاكولا كبير', price: 7.00 },
                  { id: 'sprite-l', name: 'سبرايت كبير', price: 7.00 },
                  { id: 'fanta-l', name: 'فانتا كبير', price: 7.00 },
                  { id: 'sprite-zero-l', name: 'سبرايت زيرو كبير', price: 7.00 },
                  { id: 'coca-cola-zero-l', name: 'كوكاكولا زيرو كبير', price: 7.00 }
                ]},
                { id: 'laugh', title: 'حق الضحك', type: 'single', required: true, def: 'no-need', options: [
                  { id: 'no-need', name: 'ما يحتاج', price: 0 },
                  { id: 'one-strip', name: 'حبة تشكن ستريبس', price: 2.00 },
                  { id: 'two-strips', name: 'حبتين تشكن ستريبس', price: 4.00 },
                  { id: 'two-nuggets', name: 'حبتين ناقتس', price: 4.00 },
                  { id: 'mozz-stick', name: 'حبة موزريلا ستيكس', price: 4.00 },
                  { id: 'wingers-4', name: 'ونغرزز 4 قطع', price: 7.00 },
                  { id: 'double-fryzzr', name: 'دبل دبل فرايززر', price: 13.00 }
                ]},
                { id: 'base', title: 'سيريه بوكس بوصفه مجرم و كمستكا - المكونات الأساسية', type: 'multi', style: 'check', max: 2, maxLabel: 'خيارين', options: [
                  { id: 'no-lettuce', name: 'بدون خس', price: 0 },
                  { id: 'no-cheese', name: 'بدون جبن شرائح أصفر', price: 0 }
                ]},
                { id: 'sireh-options', title: 'سيريه بوكس بوصفه مجرم و كمستكا - خيارات السيرية', type: 'multi', options: [
                  { id: 'no-sireh-sauce', name: 'بدون صوص السيريه', price: 0 }
                ]}
              ]
            }
          ]
        }
      ]
    }
  ],

  // فواصل: مقاطع إعلانية عمودية (9:16) — ضع الملفات في assets/fawasel/ بنفس الأسماء أو عدّل القائمة
  fawasel: [
    { src: 'assets/fawasel/ad1.mp4', poster: 'assets/fawasel/ad1.jpg', caption: '' },
    { src: 'assets/fawasel/ad2.mp4', poster: 'assets/fawasel/ad2.jpg', caption: '' },
    { src: 'assets/fawasel/ad3.mp4', poster: 'assets/fawasel/ad3.jpg', caption: '' },
    { type: 'image', src: 'assets/fawasel/ad4.jpg', caption: '' }   // صورة إعلانية
  ],

  // الإشعارات التعليمية — تظهر كل واحدة مرة واحدة فقط
  tips: {
    pickMeal:   'اختر وجبتك المفضلة وأضفها للسلة.',
    cart:       'لا تنسى تستخدم كود B7 قبل إتمام طلبك!',
    checkout:   'اضغط على خانة رمز الكوبون لإضافة الكود.',
    couponOpen: 'اكتب B7 في خانة الكود الترويجي.',
    typed:      'اضغط على تطبيق لتفعيل الكود.',
    applied:    'كذا أنت جاهز! كمّل طلبك.'
  }
};
