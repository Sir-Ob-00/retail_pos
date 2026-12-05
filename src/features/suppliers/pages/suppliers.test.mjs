import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { createServer } from 'vite'

test('suppliers directory, form, detail, delivery prefill, and permissions render cleanly', async () => {
  const server = await createServer({
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
  })
  try {
    const load = (path) => server.ssrLoadModule(`/src/${path}`)
    const [auth, context, perms, listMod, formMod, detailMod, receiveMod] = await Promise.all([
      load('features/auth/context/authContextDef.ts'),
      load('app/context/workspaceDataDef.ts'),
      load('features/auth/lib/permissions.ts'),
      load('features/suppliers/pages/SuppliersPage.tsx'),
      load('features/suppliers/pages/SupplierFormPage.tsx'),
      load('features/suppliers/pages/SupplierDetailPage.tsx'),
      load('features/inventory/pages/ReceiveDeliveryPage.tsx'),
    ])

    // Route permissions
    assert.equal(perms.canVisit('cashier', '/suppliers'), false)
    assert.equal(perms.canVisit('cashier', '/suppliers/sup_01/edit'), false)
    assert.equal(perms.canVisit('stockkeeper', '/suppliers/sup_01/edit'), true)
    assert.equal(perms.canVisit('business_owner', '/suppliers/sup_01/edit'), true)

    const branches = [{ id: 'b1', name: 'Main Shop', code: 'MAIN' }]
    const session = {
      user: { id: 'u1', email: 'owner@shop.test', fullName: 'Ama Mensah', memberships: [] },
      activeBusiness: {
        businessId: 'biz_sup_test',
        businessName: 'Apex Retail',
        role: 'business_owner',
        currency: 'GHS',
        timezone: 'UTC',
        branches,
      },
      activeBranch: branches[0],
    }

    const suppliers = [
      {
        id: 'sup_01',
        name: 'Accra Distributors Ltd',
        contactName: 'Samuel Mensah',
        phone: '+233 30 278 4410',
        email: 'orders@accra.example',
        paymentTerms: 'Net 30',
        outstandingBalance: 1200.5,
        notes: 'Deliveries every Tuesday morning.',
        createdAt: '2026-01-18T09:00:00Z',
        payments: [
          {
            id: 'SPAY-1042',
            amount: 500,
            method: 'Bank Transfer',
            reference: 'FT-88412',
            recordedBy: 'Ama Mensah',
            recordedAt: '2026-05-04T14:20:00Z',
          },
        ],
      },
    ]

    const deliveries = [
      {
        id: 'GRN-001',
        supplier: 'Accra Distributors Ltd',
        deliveryReference: 'DN-101',
        branchId: 'b1',
        branchName: 'Main Shop',
        receivedBy: 'Ama Mensah',
        receivedAt: '2026-05-01T10:00:00Z',
        notes: '',
        currency: 'GHS',
        lines: [],
        totalUnits: 15,
        totalCost: 1700.5,
        status: 'Posted',
      },
    ]

    const wsValue = {
      suppliers,
      deliveries,
      catalogue: [
        {
          id: 'prod_1',
          name: 'USB-C Hub',
          sku: 'HUB-001',
          category: 'Accessories',
          unit: 'Each',
          price: 100,
          status: 'Active',
          image: '',
          stockTracked: true,
        },
      ],
      balances: [],
      addSupplier: () => suppliers[0],
      updateSupplier: () => {},
      deleteSupplier: () => ({ ok: true, message: 'Deleted' }),
      recordSupplierPayment: () => ({ ok: true, message: 'Paid' }),
      receiveDelivery: () => deliveries[0],
    }

    const renderAt = (initialEntry, routePath, element) =>
      renderToStaticMarkup(
        h(
          MemoryRouter,
          { initialEntries: [initialEntry] },
          h(
            auth.AuthContext.Provider,
            { value: { session, user: session.user } },
            h(
              context.WorkspaceDataContext.Provider,
              { value: wsValue },
              h(Routes, {}, h(Route, { path: routePath, element })),
            ),
          ),
        ),
      )

    // 1. Directory renders KPIs, cards switcher, supplier card, and prefilled receive link
    const listHtml = renderAt('/suppliers', '/suppliers', h(listMod.SuppliersPage))
    for (const token of [
      'Total Suppliers',
      'With Payable',
      'Total Supplied',
      'Accounts Payable',
      'Accra Distributors Ltd',
      '/inventory/receive?supplier=sup_01',
      'Cards',
      'List',
    ]) {
      assert.ok(listHtml.includes(token), `Missing "${token}" on SuppliersPage`)
    }
    assert.ok(!listHtml.includes('Active hardware vendors'), 'Legacy hardware copy should be removed')

    // 2. Empty state renders cleanly
    const emptyHtml = renderToStaticMarkup(
      h(
        MemoryRouter,
        { initialEntries: ['/suppliers'] },
        h(
          auth.AuthContext.Provider,
          { value: { session, user: session.user } },
          h(
            context.WorkspaceDataContext.Provider,
            { value: { ...wsValue, suppliers: [], deliveries: [] } },
            h(listMod.SuppliersPage),
          ),
        ),
      ),
    )
    assert.ok(emptyHtml.includes('No suppliers added yet'))

    // 3. Invalid edit ID shows Supplier not found instead of Add Supplier
    const badEditHtml = renderAt(
      '/suppliers/missing-id/edit',
      '/suppliers/:id/edit',
      h(formMod.SupplierFormPage),
    )
    assert.ok(badEditHtml.includes('Supplier not found'))

    // 4. Add form renders 12-col layout with preview & Save & Add Another
    const newFormHtml = renderAt('/suppliers/new', '/suppliers/new', h(formMod.SupplierFormPage))
    for (const token of ['Supplier Details', 'Contact Information', 'Supplier Preview', 'Save &amp; Add Another']) {
      assert.ok(newFormHtml.includes(token), `Missing "${token}" on SupplierFormPage`)
    }

    // 5. Detail page displays notes, payment history, Pay Full, min="0.01", and prefilled Receive Stock
    const detailHtml = renderAt('/suppliers/sup_01', '/suppliers/:id', h(detailMod.SupplierDetailPage))
    for (const token of [
      'Deliveries every Tuesday morning.',
      'Payment History (1)',
      'SPAY-1042',
      'FT-88412',
      'Pay Full',
      'min="0.01"',
      '/inventory/receive?supplier=sup_01',
      'GRN-001',
    ]) {
      assert.ok(detailHtml.includes(token), `Missing "${token}" on SupplierDetailPage`)
    }

    // 6. ReceiveDeliveryPage pre-fills supplier name from ?supplier=sup_01
    const receiveHtml = renderAt(
      '/inventory/receive?supplier=sup_01',
      '/inventory/receive',
      h(receiveMod.ReceiveDeliveryPage),
    )
    assert.ok(receiveHtml.includes('value="Accra Distributors Ltd"'))
  } finally {
    await server.close()
  }
})
