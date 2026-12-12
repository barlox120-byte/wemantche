import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateConfiguratorQuote,
  computeAdminMetrics,
  computeProductReviewStats,
  computeSalesSeries,
  getClientDownloadCount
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
