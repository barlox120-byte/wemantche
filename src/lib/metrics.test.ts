import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPaymentHistoryEntries,
  calculateConfiguratorQuote,
  computeAdminMetrics,
  computeProductReviewStats,
  computeSalesSeries,
  computeTrafficAnalytics,
  countryCodeToFlag,
  getClientDownloadCount,
  getCustomOrderPaymentStatus,
  isCustomOrderPaid
} from './metrics';

const EXTRAS = [
  { key: 'stats', label: 'Analyse statistique', price: 15000 },
  { key: 'plagiat', label: 'Rapport anti-plagiat', price: 5000 }
];

test('calculateConfiguratorQuote computes base, extra pages, deadline %, and extras rounded to 500', () => {
  const quote = calculateConfiguratorQuote(
    { fixed_price: 10000, page_threshold: 15, extra_page_fee: 500 },
    20,
    { fee_percent: 40, fee_fixed: 0 },
    ['Rapport anti-plagiat'],
    EXTRAS
  );
  // base 10000 + 5*500 = 12500; deadline 40% = 5000; extra = 5000; total = 22500
  assert.deepEqual(quote, {
    base: 10000,
    pagesFee: 2500,
    deadlineFee: 5000,
    extrasFee: 5000,
    total: 22500
  });
});

test('calculateConfiguratorQuote returns null when no docType selected', () => {
  assert.equal(calculateConfiguratorQuote(null, 10, null, [], EXTRAS), null);
});

test('computeProductReviewStats averages only approved non-deleted reviews', () => {
  const reviews = [
    { id: '1', product_id: 'p1', author: 'A', rating: 5, comment: 'ok', approved: true },
    { id: '2', product_id: 'p1', author: 'B', rating: 4, comment: 'ok', approved: true },
    { id: '3', product_id: 'p1', author: 'C', rating: 1, comment: 'pending', approved: false },
    { id: '4', product_id: 'p1', author: 'D', rating: 1, comment: 'deleted', approved: true, deleted: true },
    { id: '5', product_id: 'p2', author: 'E', rating: 2, comment: 'other', approved: true }
  ];
  assert.deepEqual(computeProductReviewStats(reviews, 'p1'), {
    rating: 4.5,
    reviews_count: 2
  });
  assert.deepEqual(computeProductReviewStats(reviews, 'missing'), {
    rating: 0,
    reviews_count: 0
  });
});

test('getClientDownloadCount reflects both orderFiles downloads and tracked user.downloads_count', () => {
  const user = { email: 'Client@Test.com', downloads_count: 3 };
  const orders = [
    {
      id: 'ord-1',
      order_number: 'WM-1',
      customer_name: 'Client',
      customer_email: 'client@test.com',
      items: [],
      subtotal: 5000,
      discount: 0,
      tax: 900,
      total: 5900,
      payment_method: 'Mobile Money',
      status: 'payée'
    }
  ];
  const customOrders = [
    {
      id: 'cust-1',
      order_number: 'WM-SM-1',
      customer_name: 'Client',
      customer_email: 'client@test.com',
      phone: '',
      doc_type: 'Exposé',
      subject: 'Sujet',
      level: 'Licence',
      language: 'Français',
      pages: 10,
      deadline: '7 jours',
      format: 'PDF',
      options: [],
      instructions: '',
      estimated_price: 10000,
      status: 'terminée'
    }
  ];
  const orderFiles = [
    {
      id: 'of-1',
      order_id: 'cust-1',
      order_kind: 'custom' as const,
      file_name: 'a.pdf',
      file_ext: 'pdf',
      file_size: 100,
      file_data: '',
      version: 1,
      is_current: true,
      downloads_used: 2
    }
  ];
  assert.equal(getClientDownloadCount(user, orders, customOrders, orderFiles), 3);
  assert.equal(getClientDownloadCount({ email: 'client@test.com', downloads_count: 1 }, orders, customOrders, orderFiles), 2);
});

test('computeAdminMetrics and computeSalesSeries yield clean zeros on empty data and accurate aggregates when populated', () => {
  const now = new Date('2026-06-10T12:00:00Z').getTime();
  const emptyMetrics = computeAdminMetrics(
    {
      orders: [],
      customOrders: [],
      products: [
        {
          id: 'p1',
          title: 'Doc 1',
          description: '',
          category: 'memoires',
          type: 'Mémoire',
          price: 10000,
          pages: 40,
          level: 'Master',
          language: 'Français',
          rating: 0,
          reviews_count: 0,
          downloads: 0,
          status: 'publié'
        }
      ],
      categories: [{ id: 'c1', name: 'Mémoires', slug: 'memoires' }],
      users: [{ id: 'a1', name: 'Admin', email: 'admin@wemantche.com', role: 'super_admin', status: 'actif' }],
      reviews: [],
      messages: [],
      notifs: []
    },
    now
  );
  assert.equal(emptyMetrics.totalRevenue, 0);
  assert.equal(emptyMetrics.totalDownloads, 0);
  assert.equal(emptyMetrics.hasDownloads, false);
  assert.equal(emptyMetrics.clientCount, 0);
  assert.equal(emptyMetrics.publishedProductsCount, 1);

  const emptySeries = computeSalesSeries([], [], '7j', now);
  assert.equal(emptySeries.hasSales, false);
  assert.equal(emptySeries.periodTotal, 0);
  assert.equal(emptySeries.days.length, 7);

  const populatedMetrics = computeAdminMetrics(
    {
      orders: [
        {
          id: 'o1',
          order_number: 'WM-1',
          customer_name: 'Jean',
          customer_email: 'jean@site.com',
          items: [],
          subtotal: 10000,
          discount: 0,
          tax: 1800,
          total: 11800,
          payment_method: 'Mobile Money',
          status: 'payée',
          created_at: now
        },
        {
          id: 'o2',
          order_number: 'WM-2',
          customer_name: 'Paul',
          customer_email: 'paul@site.com',
          items: [],
          subtotal: 5000,
          discount: 0,
          tax: 900,
          total: 5900,
          payment_method: 'Fedapay',
          status: 'en attente',
          created_at: now
        }
      ],
      customOrders: [
        {
          id: 'co1',
          order_number: 'WM-SM-1',
          customer_name: 'Jean',
          customer_email: 'jean@site.com',
          phone: '',
          doc_type: 'Mémoire',
          subject: 'IA',
          level: 'Master',
          language: 'Français',
          pages: 60,
          deadline: '10 jours',
          format: 'PDF',
          options: [],
          instructions: '',
          estimated_price: 80000,
          status: 'terminée',
          created_at: now
        }
      ],
      products: [
        {
          id: 'p1',
          title: 'Doc 1',
          description: '',
          category: 'memoires',
          type: 'Mémoire',
          price: 10000,
          pages: 40,
          level: 'Master',
          language: 'Français',
          rating: 5,
          reviews_count: 1,
          downloads: 4,
          status: 'publié'
        }
      ],
      categories: [{ id: 'c1', name: 'Mémoires', slug: 'memoires' }],
      users: [
        { id: 'u1', name: 'Jean', email: 'jean@site.com', role: 'client', status: 'actif', created_at: now },
        { id: 'a1', name: 'Admin', email: 'admin@wemantche.com', role: 'super_admin', status: 'actif', created_at: now }
      ],
      reviews: [{ id: 'r1', product_id: 'p1', author: 'Jean', rating: 5, comment: 'Top', approved: false }],
      messages: [{ id: 'm1', name: 'Jean', email: 'jean@site.com', subject: 'Hi', message: 'Test', status: 'nouveau' }],
      notifs: [{ id: 'n1', user_email: 'admin@wemantche.com', title: 'New', message: 'Body', read: false, created_ts: now }]
    },
    now
  );

  assert.equal(populatedMetrics.totalRevenue, 91800);
  assert.equal(populatedMetrics.avgOrderValue, 45900);
  assert.equal(populatedMetrics.pendingOrdersCount, 1);
  assert.equal(populatedMetrics.clientCount, 1);
  assert.equal(populatedMetrics.newUsersCount, 1);
  assert.equal(populatedMetrics.pendingReviewsCount, 1);
  assert.equal(populatedMetrics.unreadMessagesCount, 1);
  assert.equal(populatedMetrics.unreadAdminNotifs, 1);
  assert.equal(populatedMetrics.categoryDownloads['Mémoires'], 4);
  assert.equal(populatedMetrics.topProducts.length, 1);

  const customAndFilesMetrics = computeAdminMetrics(
    {
      orders: [],
      customOrders: [
        {
          id: 'co2',
          order_number: 'WM-SM-2',
          customer_name: 'Amina',
          customer_email: 'amina@site.com',
          phone: '',
          doc_type: 'Mémoire',
          subject: 'Finance',
          level: 'Master',
          language: 'Français',
          pages: 50,
          deadline: '7 jours',
          format: 'PDF',
          options: [],
          instructions: '',
          estimated_price: 75000,
          status: 'livrée',
          created_at: now
        }
      ],
      products: [
        {
          id: 'p1',
          title: 'Doc 1',
          description: '',
          category: 'memoires',
          type: 'Mémoire',
          price: 10000,
          pages: 40,
          level: 'Master',
          language: 'Français',
          rating: 0,
          reviews_count: 0,
          downloads: 0,
          status: 'publié'
        }
      ],
      categories: [{ id: 'c1', name: 'Mémoires', slug: 'memoires' }],
      users: [],
      reviews: [],
      messages: [],
      notifs: [],
      orderFiles: [
        {
          id: 'of-custom',
          order_id: 'co2',
          order_kind: 'custom',
          file_name: 'memoire.pdf',
          file_ext: 'pdf',
          file_size: 2048,
          file_data: '',
          version: 1,
          is_current: true,
          downloads_used: 3
        }
      ]
    },
    now
  );
  assert.equal(customAndFilesMetrics.totalRevenue, 75000);
  assert.equal(customAndFilesMetrics.avgOrderValue, 75000);
  assert.equal(customAndFilesMetrics.catalogDownloads, 0);
  assert.equal(customAndFilesMetrics.customDownloads, 3);
  assert.equal(customAndFilesMetrics.totalDownloads, 3);
  assert.equal(customAndFilesMetrics.hasDownloads, false);

  const populatedSeries = computeSalesSeries(
    [
      {
        id: 'o1',
        order_number: 'WM-1',
        customer_name: 'Jean',
        customer_email: 'jean@site.com',
        items: [],
        subtotal: 10000,
        discount: 0,
        tax: 1800,
        total: 11800,
        payment_method: 'Mobile Money',
        status: 'payée',
        created_at: now
      }
    ],
    [],
    '7j',
    now
  );
  assert.equal(populatedSeries.hasSales, true);
  assert.equal(populatedSeries.periodTotal, 11800);
});

test('computeTrafficAnalytics aggregates countries, cities, pages, devices, browsers, OS, and referrers cleanly', () => {
  const now = new Date('2026-06-10T12:00:00Z').getTime();
  assert.equal(countryCodeToFlag('BJ'), '🇧🇯');
  assert.equal(countryCodeToFlag(''), '🌍');

  const empty = computeTrafficAnalytics([], '7j', now);
  assert.equal(empty.totalViews, 0);
  assert.equal(empty.countries.length, 0);
  assert.equal(empty.pages.length, 0);

  const summary = computeTrafficAnalytics(
    [
      {
        id: 'v1',
        session_id: 's1',
        visitor_id: 'vis-1',
        path: '/',
        page_title: 'Accueil — WEMANTCHE REDACTION',
        referrer: 'Google',
        country: 'Bénin',
        country_code: 'BJ',
        city: 'Cotonou',
        device_type: 'Mobile',
        browser: 'Chrome',
        os: 'Android',
        language: 'fr-FR',
        visited_ts: now - 3600_000,
      },
      {
        id: 'v2',
        session_id: 's1',
        visitor_id: 'vis-1',
        path: '/catalogue',
        page_title: 'Catalogue',
        referrer: 'Accès direct',
        country: 'Bénin',
        country_code: 'BJ',
        city: 'Cotonou',
        device_type: 'Mobile',
        browser: 'Chrome',
        os: 'Android',
        language: 'fr-FR',
        visited_ts: now - 1800_000,
      },
      {
        id: 'v3',
        session_id: 's2',
        visitor_id: 'vis-2',
        path: '/catalogue',
        page_title: 'Catalogue',
        referrer: 'WhatsApp',
        country: 'France',
        country_code: 'FR',
        city: 'Paris',
        device_type: 'Ordinateur',
        browser: 'Safari',
        os: 'macOS',
        language: 'fr-FR',
        visited_ts: now - 2 * 86400_000,
      },
      {
        id: 'v4',
        session_id: 's3',
        visitor_id: 'vis-3',
        path: '/contact',
        page_title: 'Contact',
        referrer: 'Facebook',
        country: 'Togo',
        country_code: 'TG',
        city: 'Lomé',
        device_type: 'Mobile',
        browser: 'Chrome',
        os: 'Android',
        language: 'fr-TG',
        visited_ts: now - 20 * 86400_000, // outside 7j, inside 30j
      }
    ],
    '7j',
    now
  );

  assert.equal(summary.totalViews, 3);
  assert.equal(summary.uniqueVisitors, 2);
  assert.equal(summary.uniqueSessions, 2);
  assert.equal(summary.avgPagesPerSession, 1.5);
  assert.equal(summary.countriesCount, 2);
  assert.equal(summary.countries[0].country, 'Bénin');
  assert.equal(summary.countries[0].views, 2);
  assert.equal(summary.countries[0].visitors, 1);
  assert.equal(summary.countries[0].topCity, 'Cotonou');
  assert.equal(summary.pages[0].path, '/catalogue');
  assert.equal(summary.pages[0].views, 2);
  assert.equal(summary.devices[0].label, 'Mobile');
  assert.equal(summary.browsers[0].label, 'Chrome');
  assert.equal(summary.referrers.length, 3);

  const summary30 = computeTrafficAnalytics(
    [
      {
        id: 'v4',
        session_id: 's3',
        visitor_id: 'vis-3',
        path: '/contact',
        country: 'Togo',
        country_code: 'TG',
        visited_ts: now - 20 * 86400_000,
      }
    ],
    '30j',
    now
  );
  assert.equal(summary30.totalViews, 1);
});

test('isCustomOrderPaid excludes unpaid custom orders and buildPaymentHistoryEntries aggregates all payments', () => {
  const now = new Date('2026-06-10T12:00:00Z').getTime();
  const unpaidPending = {
    id: 'co-unpaid',
    order_number: 'WM-SM-101',
    customer_name: 'Koffi',
    customer_email: 'koffi@site.com',
    phone: '+22901010101',
    doc_type: 'Mémoire',
    subject: 'IA Finance',
    level: 'Master',
    language: 'Français',
    pages: 60,
    deadline: '7 jours',
    format: 'PDF + Word',
    options: [],
    instructions: '',
    estimated_price: 85000,
    status: 'en attente de paiement',
    payment_status: 'en attente',
    payment_method: 'FedaPay',
    payment_ref: 'tx-101',
    created_at: now - 1000
  };
  const failedCustom = {
    ...unpaidPending,
    id: 'co-failed',
    order_number: 'WM-SM-102',
    status: 'annulée',
    payment_status: 'annulée',
    payment_ref: '',
    created_at: now - 2000
  };
  const paidCustom = {
    ...unpaidPending,
    id: 'co-paid',
    order_number: 'WM-SM-103',
    status: 'reçue',
    payment_status: 'payée',
    payment_ref: 'tx-103',
    created_at: now
  };
  const legacyPaidCustom = {
    ...unpaidPending,
    id: 'co-legacy',
    order_number: 'WM-SM-100',
    status: 'terminée',
    payment_status: '',
    created_at: now - 5000
  };

  assert.equal(isCustomOrderPaid(unpaidPending), false);
  assert.equal(isCustomOrderPaid(failedCustom), false);
  assert.equal(isCustomOrderPaid(paidCustom), true);
  assert.equal(isCustomOrderPaid(legacyPaidCustom), true);
  assert.equal(isCustomOrderPaid({ ...paidCustom, payment_status: 'remboursée', status: 'livrée' }), false);

  assert.equal(getCustomOrderPaymentStatus(unpaidPending), 'en attente');
  assert.equal(getCustomOrderPaymentStatus(failedCustom), 'annulée');
  assert.equal(getCustomOrderPaymentStatus(paidCustom), 'payée');

  const catalogOrder = {
    id: 'ord-1',
    order_number: 'WM-2026-1',
    customer_name: 'Amina',
    customer_email: 'amina@site.com',
    items: [JSON.stringify({ title: 'Business Plan Agro', qty: 1 })],
    subtotal: 25000,
    discount: 0,
    tax: 0,
    total: 25000,
    payment_method: 'Mobile Money',
    payment_ref: 'tx-cat-1',
    status: 'payée',
    created_at: now - 500
  };

  const history = buildPaymentHistoryEntries(
    [catalogOrder],
    [unpaidPending, failedCustom, paidCustom, legacyPaidCustom]
  );

  assert.equal(history.entries.length, 5);
  assert.equal(history.entries[0].orderNumber, 'WM-SM-103');
  assert.equal(history.paidCount, 3);
  assert.equal(history.paidCatalogCount, 1);
  assert.equal(history.paidCustomCount, 2);
  assert.equal(history.totalPaidAmount, 25000 + 85000 + 85000);
  assert.equal(history.pendingCount, 1);
  assert.equal(history.pendingAmount, 85000);
  assert.equal(history.unpaidCustomCount, 2);
  assert.equal(history.cancelledOrRefundedCount, 1);
});
