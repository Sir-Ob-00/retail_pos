import { PRODUCT_IMAGES } from '../../../shared/lib/productImages'
import type { StockBalanceRow, StockMovementRow } from '../types'

export const INITIAL_BALANCES: StockBalanceRow[] = [
  { id: 'bal_1', productName: 'MacBook Pro 14" M3', sku: 'SKU-LPT-MBP14', image: PRODUCT_IMAGES.macbook, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 6, reorder: 5, revision: 14, initialized: true },
  { id: 'bal_2', productName: 'Dell OptiPlex 7010 PC', sku: 'SKU-PC-OPT7010', image: PRODUCT_IMAGES.dellOptiplex, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 3, reorder: 6, revision: 11, initialized: true },
  { id: 'bal_3', productName: 'RTX 4070 Gaming PC', sku: 'SKU-PC-RTX4070', image: PRODUCT_IMAGES.gamingPc, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: -1, reorder: 4, revision: 9, initialized: true },
  { id: 'bal_4', productName: 'Dell XPS 15 OLED', sku: 'SKU-LPT-XPS15', image: PRODUCT_IMAGES.dellXps, branchId: 'br_east_legon', branchName: 'East Legon Branch', onHand: 8, reorder: 5, revision: 7, initialized: true },
  { id: 'bal_5', productName: 'ThinkPad X1 Carbon', sku: 'SKU-LPT-TPX1', image: PRODUCT_IMAGES.thinkpad, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 9, reorder: 5, revision: 12, initialized: true },
  { id: 'bal_6', productName: 'Dell 27" 4K Monitor', sku: 'SKU-MON-U2723', image: PRODUCT_IMAGES.monitor4k, branchId: 'br_east_legon', branchName: 'East Legon Branch', onHand: 4, reorder: 8, revision: 6, initialized: true },
  { id: 'bal_7', productName: 'Samsung 990 Pro 2TB SSD', sku: 'SKU-SSD-990P2T', image: PRODUCT_IMAGES.nvmeSsd, branchId: 'br_east_legon', branchName: 'East Legon Branch', onHand: 18, reorder: 10, revision: 19, initialized: true },
  { id: 'bal_8', productName: 'Keychron K2 Keyboard', sku: 'SKU-KBD-K2PRO', image: PRODUCT_IMAGES.keyboard, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 14, reorder: 8, revision: 8, initialized: true },
]

export const INITIAL_MOVEMENTS: StockMovementRow[] = [
  { ref: 'MOV-0891', productName: 'MacBook Pro 14" M3', sku: 'SKU-LPT-MBP14', image: PRODUCT_IMAGES.macbook, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Received', qtyChange: 12, balanceAfter: 6, actor: 'Kofi Addo', time: '10:30 AM' },
  { ref: 'MOV-0890', productName: 'Dell OptiPlex 7010 PC', sku: 'SKU-PC-OPT7010', image: PRODUCT_IMAGES.dellOptiplex, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Sale', qtyChange: -2, balanceAfter: 3, actor: 'Till 01', time: '10:15 AM' },
  { ref: 'MOV-0889', productName: 'RTX 4070 Gaming PC', sku: 'SKU-PC-RTX4070', image: PRODUCT_IMAGES.gamingPc, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Sale', qtyChange: -1, balanceAfter: -1, actor: 'Till 01', time: '09:44 AM' },
  { ref: 'MOV-0888', productName: 'Dell 27" 4K Monitor', sku: 'SKU-MON-U2723', image: PRODUCT_IMAGES.monitor4k, branchId: 'br_east_legon', branchName: 'East Legon Branch', type: 'Transfer', qtyChange: 6, balanceAfter: 4, actor: 'Emmanuel T.', time: '09:20 AM' },
  { ref: 'MOV-0887', productName: 'Keychron K2 Keyboard', sku: 'SKU-KBD-K2PRO', image: PRODUCT_IMAGES.keyboard, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Damaged', qtyChange: -1, balanceAfter: 14, actor: 'Abena Osei', time: '08:50 AM' },
  { ref: 'MOV-0886', productName: 'Samsung 990 Pro 2TB SSD', sku: 'SKU-SSD-990P2T', image: PRODUCT_IMAGES.nvmeSsd, branchId: 'br_east_legon', branchName: 'East Legon Branch', type: 'Received', qtyChange: 20, balanceAfter: 18, actor: 'Kofi Addo', time: '08:10 AM' },
]


