import { useCallback, useMemo, useState } from 'react'
import { INITIAL_POS_PRODUCTS } from '../../features/sales/data/posCatalog'
import { PRODUCT_IMAGES, STAFF_AVATARS } from '../../shared/lib/productImages'
import {
  WorkspaceDataContext,
  type BranchRow,
  type CatalogueItem,
  type StaffMember,
  type StaffStatus,
  type StockBalanceRow,
  type StockMovementRow,
  type StockTransfer,
  type TillDevice,
  type TillStatus,
} from './workspaceDataDef'

const PLAN_MAX_SHOPS = 3

const INITIAL_TILLS: TillDevice[] = [
  { id: 'till_1', name: 'Osu Main Counter', code: 'OSU-TILL-01', receiptPrefix: 'REC-OSU-1', branchId: 'br_osu', branchName: 'Osu Flagship', status: 'Online', lastSync: '30s ago', queuedEvents: 0, ackedToday: 42, authExpiry: '14 Dec 2026', appVersion: 'v1.4.2' },
  { id: 'till_2', name: 'Osu Express Desk', code: 'OSU-TILL-02', receiptPrefix: 'REC-OSU-2', branchId: 'br_osu', branchName: 'Osu Flagship', status: 'Online', lastSync: '1m ago', queuedEvents: 0, ackedToday: 29, authExpiry: '14 Dec 2026', appVersion: 'v1.4.2' },
  { id: 'till_3', name: 'East Legon Checkout 1', code: 'EL-TILL-01', receiptPrefix: 'REC-EL-1', branchId: 'br_east_legon', branchName: 'East Legon Branch', status: 'Online', lastSync: '45s ago', queuedEvents: 0, ackedToday: 31, authExpiry: '14 Dec 2026', appVersion: 'v1.4.2' },
  { id: 'till_4', name: 'East Legon Checkout 2', code: 'EL-TILL-02', receiptPrefix: 'REC-EL-2', branchId: 'br_east_legon', branchName: 'East Legon Branch', status: 'Offline', lastSync: '18m ago', queuedEvents: 3, ackedToday: 14, authExpiry: '10 Dec 2026', appVersion: 'v1.4.1', exceptionNote: '3 offline cash sales queued locally while fibre router reconnects.' },
  { id: 'till_5', name: 'Osu Repairs Counter', code: 'OSU-TILL-03', receiptPrefix: 'REC-OSU-3', branchId: 'br_osu', branchName: 'Osu Flagship', status: 'Revoked', lastSync: '25 Nov', queuedEvents: 0, ackedToday: 0, authExpiry: 'Revoked', appVersion: 'v1.3.9' },
]

const INITIAL_CATALOGUE: CatalogueItem[] = INITIAL_POS_PRODUCTS.map((p, idx) => ({
  id: p.id,
  name: p.name,
  sku: p.sku,
  barcode: p.barcode,
  category: p.category,
  price: p.price,
  branchOverridePrice: idx === 0 ? 18900 : idx === 4 ? 10100 : undefined,
  stock: p.stock,
  reorderThreshold: p.category === 'Accessories' ? 10 : 5,
  trackStock: true,
  status: 'Active',
  image: p.image,
}))

const INITIAL_BALANCES: StockBalanceRow[] = [
  { id: 'bal_1', productName: 'MacBook Pro 14" M3', sku: 'SKU-LPT-MBP14', image: PRODUCT_IMAGES.macbook, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 6, reorder: 5, revision: 14 },
  { id: 'bal_2', productName: 'Dell OptiPlex 7010 PC', sku: 'SKU-PC-OPT7010', image: PRODUCT_IMAGES.dellOptiplex, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 3, reorder: 6, revision: 11 },
  { id: 'bal_3', productName: 'RTX 4070 Gaming PC', sku: 'SKU-PC-RTX4070', image: PRODUCT_IMAGES.gamingPc, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: -1, reorder: 4, revision: 9 },
  { id: 'bal_4', productName: 'Dell XPS 15 OLED', sku: 'SKU-LPT-XPS15', image: PRODUCT_IMAGES.dellXps, branchId: 'br_east_legon', branchName: 'East Legon Branch', onHand: 8, reorder: 5, revision: 7 },
  { id: 'bal_5', productName: 'ThinkPad X1 Carbon', sku: 'SKU-LPT-TPX1', image: PRODUCT_IMAGES.thinkpad, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 9, reorder: 5, revision: 12 },
  { id: 'bal_6', productName: 'Dell 27" 4K Monitor', sku: 'SKU-MON-U2723', image: PRODUCT_IMAGES.monitor4k, branchId: 'br_east_legon', branchName: 'East Legon Branch', onHand: 4, reorder: 8, revision: 6 },
  { id: 'bal_7', productName: 'Samsung 990 Pro 2TB SSD', sku: 'SKU-SSD-990P2T', image: PRODUCT_IMAGES.nvmeSsd, branchId: 'br_east_legon', branchName: 'East Legon Branch', onHand: 18, reorder: 10, revision: 19 },
  { id: 'bal_8', productName: 'Keychron K2 Keyboard', sku: 'SKU-KBD-K2PRO', image: PRODUCT_IMAGES.keyboard, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 14, reorder: 8, revision: 8 },
]

const INITIAL_MOVEMENTS: StockMovementRow[] = [
  { ref: 'MOV-0891', productName: 'MacBook Pro 14" M3', sku: 'SKU-LPT-MBP14', image: PRODUCT_IMAGES.macbook, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Received', qtyChange: 12, balanceAfter: 6, actor: 'Kofi Addo', time: '10:30 AM' },
  { ref: 'MOV-0890', productName: 'Dell OptiPlex 7010 PC', sku: 'SKU-PC-OPT7010', image: PRODUCT_IMAGES.dellOptiplex, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Sale', qtyChange: -2, balanceAfter: 3, actor: 'Till 01', time: '10:15 AM' },
  { ref: 'MOV-0889', productName: 'RTX 4070 Gaming PC', sku: 'SKU-PC-RTX4070', image: PRODUCT_IMAGES.gamingPc, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Sale', qtyChange: -1, balanceAfter: -1, actor: 'Till 01', time: '09:44 AM' },
  { ref: 'MOV-0888', productName: 'Dell 27" 4K Monitor', sku: 'SKU-MON-U2723', image: PRODUCT_IMAGES.monitor4k, branchId: 'br_east_legon', branchName: 'East Legon Branch', type: 'Transfer', qtyChange: 6, balanceAfter: 4, actor: 'Emmanuel T.', time: '09:20 AM' },
  { ref: 'MOV-0887', productName: 'Keychron K2 Keyboard', sku: 'SKU-KBD-K2PRO', image: PRODUCT_IMAGES.keyboard, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Damaged', qtyChange: -1, balanceAfter: 14, actor: 'Abena Osei', time: '08:50 AM' },
  { ref: 'MOV-0886', productName: 'Samsung 990 Pro 2TB SSD', sku: 'SKU-SSD-990P2T', image: PRODUCT_IMAGES.nvmeSsd, branchId: 'br_east_legon', branchName: 'East Legon Branch', type: 'Received', qtyChange: 20, balanceAfter: 18, actor: 'Kofi Addo', time: '08:10 AM' },
]

const INITIAL_TRANSFERS: StockTransfer[] = [
  { id: 'TRF-2026-041', productName: 'MacBook Pro 14" M3', sku: 'SKU-LPT-MBP14', image: PRODUCT_IMAGES.macbook, fromBranch: 'Osu Flagship', toBranch: 'East Legon Branch', dispatchedQty: 4, receivedQty: null, status: 'Dispatched', updatedAt: 'Today, 09:40 AM', actor: 'Kofi Addo' },
  { id: 'TRF-2026-040', productName: 'Dell 27" 4K Monitor', sku: 'SKU-MON-U2723', image: PRODUCT_IMAGES.monitor4k, fromBranch: 'Osu Flagship', toBranch: 'East Legon Branch', dispatchedQty: 6, receivedQty: 6, status: 'Received', updatedAt: 'Today, 08:25 AM', actor: 'Emmanuel Tetteh' },
  { id: 'TRF-2026-039', productName: 'Keychron K2 Keyboard', sku: 'SKU-KBD-K2PRO', image: PRODUCT_IMAGES.keyboard, fromBranch: 'East Legon Branch', toBranch: 'Osu Flagship', dispatchedQty: 10, receivedQty: 9, status: 'Shortfall', updatedAt: 'Yesterday', actor: 'Abena Osei' },
  { id: 'TRF-2026-038', productName: 'Dell OptiPlex 7010 PC', sku: 'SKU-PC-OPT7010', image: PRODUCT_IMAGES.dellOptiplex, fromBranch: 'Osu Flagship', toBranch: 'East Legon Branch', dispatchedQty: 3, receivedQty: null, status: 'Draft', updatedAt: 'Yesterday', actor: 'Ama Boateng' },
  { id: 'TRF-2026-037', productName: 'Samsung 990 Pro 2TB SSD', sku: 'SKU-SSD-990P2T', image: PRODUCT_IMAGES.nvmeSsd, fromBranch: 'Osu Flagship', toBranch: 'East Legon Branch', dispatchedQty: 15, receivedQty: 15, status: 'Received', updatedAt: '28 Nov', actor: 'Kofi Addo' },
]

const INITIAL_BRANCHES: BranchRow[] = [
  { id: 'br_osu', name: 'Osu Flagship', code: 'OSU-01', city: 'Accra', address: '42 Oxford Street, Osu', manager: 'Ama Boateng', tillsCount: 2, staffCount: 4, openShifts: 1, isHeadquarters: true, status: 'Active' },
  { id: 'br_east_legon', name: 'East Legon Branch', code: 'ELG-02', city: 'Accra', address: '18 Lagos Avenue, East Legon', manager: 'Emmanuel Tetteh', tillsCount: 2, staffCount: 3, openShifts: 0, isHeadquarters: false, status: 'Active' },
]

const INITIAL_STAFF: StaffMember[] = [
  { id: 'stf_1', name: 'Kwame Mensah', email: 'kwame@apextech.gh', avatar: STAFF_AVATARS.kofi, role: 'Owner', branches: ['All Branches'], mfaEnabled: true, status: 'Active' },
  { id: 'stf_2', name: 'Ama Boateng', email: 'ama@apextech.gh', avatar: STAFF_AVATARS.abena, role: 'Branch Manager', branches: ['Osu Flagship'], mfaEnabled: true, status: 'Active' },
  { id: 'stf_3', name: 'Emmanuel Tetteh', email: 'emmanuel@apextech.gh', avatar: STAFF_AVATARS.emmanuel, role: 'Branch Manager', branches: ['East Legon Branch'], mfaEnabled: true, status: 'Active' },
  { id: 'stf_4', name: 'Kofi Addo', email: 'kofi.addo@apextech.gh', avatar: STAFF_AVATARS.kofi, role: 'Stockkeeper', branches: ['Osu Flagship', 'East Legon Branch'], mfaEnabled: false, status: 'Active' },
  { id: 'stf_5', name: 'Grace Asante', email: 'grace@apextech.gh', avatar: STAFF_AVATARS.grace, role: 'Cashier', branches: ['East Legon Branch'], mfaEnabled: false, status: 'Active' },
  { id: 'stf_6', name: 'Yaw Owusu', email: 'yaw.owusu@apextech.gh', role: 'Cashier', branches: ['Osu Flagship'], mfaEnabled: false, status: 'Invited' },
]

let seqTill = 5
let seqProd = 100
let seqMov = 891
let seqTrf = 41
let seqBranch = 3
let seqStaff = 6

export function WorkspaceDataProvider({ children }: { children: React.ReactNode }) {
  const [tills, setTills] = useState<TillDevice[]>(INITIAL_TILLS)
  const [catalogue, setCatalogue] = useState<CatalogueItem[]>(INITIAL_CATALOGUE)
  const [balances, setBalances] = useState<StockBalanceRow[]>(INITIAL_BALANCES)
  const [movements, setMovements] = useState<StockMovementRow[]>(INITIAL_MOVEMENTS)
  const [transfers, setTransfers] = useState<StockTransfer[]>(INITIAL_TRANSFERS)
  const [branches, setBranches] = useState<BranchRow[]>(INITIAL_BRANCHES)
  const [staff, setStaff] = useState<StaffMember[]>(INITIAL_STAFF)

  // Tills
  const enrolTill = useCallback(
    (input: { name: string; branchId: string; branchName: string; branchCode: string }) => {
      seqTill += 1
      const prefix = input.branchCode.split('-')[0] || 'OSU'
      const code = `${prefix}-TILL-0${seqTill}`
      const token = `POS-${prefix}-${seqTill}9X4-AUTH`
      const till: TillDevice = {
        id: `till_${seqTill}`,
        name: input.name,
        code,
        receiptPrefix: `REC-${prefix}-${seqTill}`,
        branchId: input.branchId,
        branchName: input.branchName,
        status: 'Online',
        lastSync: 'Just now',
        queuedEvents: 0,
        ackedToday: 0,
        authExpiry: '15 Dec 2026',
        appVersion: 'v1.4.2',
      }
      setTills((prev) => [till, ...prev])
      return { till, token }
    },
    [],
  )

  const syncTill = useCallback((tillId: string) => {
    setTills((prev) =>
      prev.map((t) =>
        t.id === tillId
          ? {
              ...t,
              status: 'Online',
              lastSync: 'Just now',
              ackedToday: t.ackedToday + t.queuedEvents,
              queuedEvents: 0,
              exceptionNote: undefined,
            }
          : t,
      ),
    )
  }, [])

  const toggleRevokeTill = useCallback((tillId: string) => {
    let nextStatus: TillStatus = 'Revoked'
    setTills((prev) =>
      prev.map((t) => {
        if (t.id !== tillId) return t
        nextStatus = t.status === 'Revoked' ? 'Online' : 'Revoked'
        return {
          ...t,
          status: nextStatus,
          lastSync: nextStatus === 'Online' ? 'Just now' : t.lastSync,
          authExpiry: nextStatus === 'Online' ? '15 Dec 2026' : 'Revoked',
        }
      }),
    )
    return nextStatus
  }, [])

  // Catalogue
  const addProduct = useCallback((input: Omit<CatalogueItem, 'id' | 'status'>) => {
    seqProd += 1
    const created: CatalogueItem = {
      ...input,
      id: `prod_custom_${seqProd}`,
      status: 'Active',
    }
    setCatalogue((prev) => [created, ...prev])
    return created
  }, [])

  const updateProduct = useCallback((id: string, input: Partial<CatalogueItem>) => {
    setCatalogue((prev) => prev.map((i) => (i.id === id ? { ...i, ...input } : i)))
  }, [])

  const toggleProductStatus = useCallback((id: string) => {
    let next: 'Active' | 'Retired' = 'Retired'
    setCatalogue((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i
        next = i.status === 'Active' ? 'Retired' : 'Active'
        return { ...i, status: next }
      }),
    )
    return next
  }, [])

  const importSampleCsv = useCallback(() => {
    seqProd += 1
    const imported: CatalogueItem = {
      id: `prod_csv_${seqProd}`,
      name: 'ASUS ROG Zephyrus G14',
      sku: 'SKU-LPT-ASUSG14',
      barcode: '8901001009',
      category: 'Laptops',
      price: 16800,
      stock: 4,
      reorderThreshold: 5,
      trackStock: true,
      status: 'Active',
      image: PRODUCT_IMAGES.dellXps,
    }
    setCatalogue((prev) => (prev.some((p) => p.sku === imported.sku) ? prev : [imported, ...prev]))
  }, [])

  // Inventory
  const postStockMovement = useCallback(
    (input: {
      balanceId: string
      mode: 'receive' | 'adjust'
      qty: number
      reason: string
      actor: string
    }) => {
      const target = balances.find((b) => b.id === input.balanceId)
      if (!target) return null

      const delta = input.mode === 'receive' ? Math.abs(input.qty) : input.qty
      const newBalance = target.onHand + delta
      seqMov += 1
      const ref = `MOV-0${seqMov}`

      setBalances((prev) =>
        prev.map((b) =>
          b.id === target.id ? { ...b, onHand: newBalance, revision: b.revision + 1 } : b,
        ),
      )

      const row: StockMovementRow = {
        ref,
        productName: target.productName,
        sku: target.sku,
        image: target.image,
        branchId: target.branchId,
        branchName: target.branchName,
        type:
          input.mode === 'receive'
            ? 'Received'
            : input.reason === 'Damaged Stock'
              ? 'Damaged'
              : 'Adjusted',
        qtyChange: delta,
        balanceAfter: newBalance,
        actor: input.actor,
        time: 'Just now',
      }
      setMovements((prev) => [row, ...prev])
      return { ref, productName: target.productName, branchName: target.branchName, newBalance, delta }
    },
    [balances],
  )

  // Transfers
  const createTransfer = useCallback(
    (input: {
      productName: string
      sku: string
      image: string
      fromBranch: string
      toBranch: string
      qty: number
      actor: string
    }) => {
      seqTrf += 1
      const created: StockTransfer = {
        id: `TRF-2026-0${seqTrf}`,
        productName: input.productName,
        sku: input.sku,
        image: input.image,
        fromBranch: input.fromBranch,
        toBranch: input.toBranch,
        dispatchedQty: input.qty,
        receivedQty: null,
        status: 'Draft',
        updatedAt: 'Just now',
        actor: input.actor,
      }
      setTransfers((prev) => [created, ...prev])
      return created
    },
    [],
  )

  const dispatchTransfer = useCallback((id: string) => {
    setTransfers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: 'Dispatched', updatedAt: 'Just now' } : t)),
    )
  }, [])

  const receiveTransfer = useCallback(
    (id: string, acceptedQty: number) => {
      const target = transfers.find((t) => t.id === id)
      const dispatched = target?.dispatchedQty ?? acceptedQty
      const clamped = Math.max(0, Math.min(dispatched, acceptedQty))
      const isShortfall = clamped < dispatched

      setTransfers((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                receivedQty: clamped,
                status: isShortfall ? 'Shortfall' : 'Received',
                updatedAt: 'Just now',
              }
            : t,
        ),
      )
      return { isShortfall, shortfall: dispatched - clamped }
    },
    [transfers],
  )

  const resolveShortfall = useCallback((id: string) => {
    setTransfers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: 'Received', updatedAt: 'Just now' } : t)),
    )
  }, [])

  // Branches
  const addBranch = useCallback(
    (input: { name: string; code: string; city: string; address: string; manager: string }) => {
      seqBranch += 1
      const created: BranchRow = {
        id: `br_${seqBranch}`,
        name: input.name,
        code: input.code || `BR-0${seqBranch}`,
        city: input.city || 'Accra',
        address: input.address,
        manager: input.manager || 'Unassigned',
        tillsCount: 0,
        staffCount: 1,
        openShifts: 0,
        isHeadquarters: false,
        status: 'Active',
      }
      setBranches((prev) => [...prev, created])
      return created
    },
    [],
  )

  const updateBranch = useCallback((id: string, input: Partial<BranchRow>) => {
    setBranches((prev) => prev.map((b) => (b.id === id ? { ...b, ...input } : b)))
  }, [])

  const toggleArchiveBranch = useCallback(
    (id: string) => {
      const br = branches.find((b) => b.id === id)
      if (!br) return { ok: false, message: 'Branch not found.' }
      const activeCount = branches.filter((b) => b.status === 'Active').length
      if (br.status === 'Active' && br.openShifts > 0) {
        return {
          ok: false,
          message: `Cannot archive ${br.name}: close ${br.openShifts} open shift first.`,
        }
      }
      if (br.status === 'Archived' && activeCount >= PLAN_MAX_SHOPS) {
        return {
          ok: false,
          message: `Cannot reactivate ${br.name}: plan limit (${PLAN_MAX_SHOPS} active shops) reached.`,
        }
      }
      const next = br.status === 'Active' ? 'Archived' : 'Active'
      setBranches((prev) => prev.map((b) => (b.id === id ? { ...b, status: next } : b)))
      return {
        ok: true,
        message: `${br.name} ${next === 'Archived' ? 'archived (history preserved)' : 'reactivated'}.`,
      }
    },
    [branches],
  )

  // Staff
  const inviteStaff = useCallback(
    (input: { name: string; email: string; role: StaffMember['role']; branches: string[] }) => {
      seqStaff += 1
      const created: StaffMember = {
        id: `stf_${seqStaff}`,
        name: input.name,
        email: input.email,
        role: input.role,
        branches: input.branches,
        mfaEnabled: false,
        status: 'Invited',
      }
      setStaff((prev) => [created, ...prev])
      return created
    },
    [],
  )

  const toggleRevokeStaff = useCallback((id: string) => {
    let next: StaffStatus | null = null
    setStaff((prev) =>
      prev.map((m) => {
        if (m.id !== id || m.role === 'Owner') return m
        next = m.status === 'Revoked' ? 'Active' : 'Revoked'
        return { ...m, status: next }
      }),
    )
    return next
  }, [])

  const value = useMemo(
    () => ({
      tills,
      enrolTill,
      syncTill,
      toggleRevokeTill,
      catalogue,
      addProduct,
      updateProduct,
      toggleProductStatus,
      importSampleCsv,
      balances,
      movements,
      postStockMovement,
      transfers,
      createTransfer,
      dispatchTransfer,
      receiveTransfer,
      resolveShortfall,
      branches,
      planMaxShops: PLAN_MAX_SHOPS,
      addBranch,
      updateBranch,
      toggleArchiveBranch,
      staff,
      inviteStaff,
      toggleRevokeStaff,
    }),
    [
      tills,
      enrolTill,
      syncTill,
      toggleRevokeTill,
      catalogue,
      addProduct,
      updateProduct,
      toggleProductStatus,
      importSampleCsv,
      balances,
      movements,
      postStockMovement,
      transfers,
      createTransfer,
      dispatchTransfer,
      receiveTransfer,
      resolveShortfall,
      branches,
      addBranch,
      updateBranch,
      toggleArchiveBranch,
      staff,
      inviteStaff,
      toggleRevokeStaff,
    ],
  )

  return <WorkspaceDataContext.Provider value={value}>{children}</WorkspaceDataContext.Provider>
}

export default WorkspaceDataProvider
