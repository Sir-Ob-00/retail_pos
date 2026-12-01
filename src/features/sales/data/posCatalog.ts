import type { PosProduct } from '../context/salesContextDef'

let receiptSequence = 1050

export function createNextReceiptMeta(prefix: string) {
  receiptSequence += 1
  const now = new Date()
  return {
    receiptId: `REC-${prefix}-${receiptSequence}`,
    saleUuid:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sale-${prefix.toLowerCase()}-${receiptSequence}`,
    date: now.toISOString().slice(0, 10),
    time: now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    seq: receiptSequence,
  }
}

export const INITIAL_POS_PRODUCTS: PosProduct[] = [
  {
    id: 'prod_mbp_14',
    name: 'MacBook Pro 14" M3',
    sku: 'SKU-LPT-MBP14',
    barcode: '8901001001',
    category: 'Laptops',
    price: 18500,
    stock: 6,
    image:
      'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_xps_15',
    name: 'Dell XPS 15 OLED',
    sku: 'SKU-LPT-XPS15',
    barcode: '8901001002',
    category: 'Laptops',
    price: 15900,
    stock: 8,
    image:
      'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_thinkpad_x1',
    name: 'ThinkPad X1 Carbon',
    sku: 'SKU-LPT-TPX1',
    barcode: '8901001003',
    category: 'Laptops',
    price: 12150,
    stock: 9,
    image:
      'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_elitebook_840',
    name: 'HP EliteBook 840 G10',
    sku: 'SKU-LPT-EB840',
    barcode: '8901001004',
    category: 'Laptops',
    price: 10800,
    stock: 11,
    image:
      'https://images.unsplash.com/photo-1541807084-5c52b6b3adef?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_optiplex_7010',
    name: 'Dell OptiPlex 7010 PC',
    sku: 'SKU-PC-OPT7010',
    barcode: '8901002001',
    category: 'Desktops',
    price: 9800,
    stock: 5,
    image:
      'https://images.unsplash.com/photo-1587831990711-23ca6441447b?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_gaming_pc',
    name: 'RTX 4070 Gaming PC',
    sku: 'SKU-PC-RTX4070',
    barcode: '8901002002',
    category: 'Desktops',
    price: 16400,
    stock: 3,
    image:
      'https://images.unsplash.com/photo-1593640408182-31c70c8268f5?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_imac_24',
    name: 'iMac 24" M3 Desktop',
    sku: 'SKU-AIO-IMAC24',
    barcode: '8901002003',
    category: 'Desktops',
    price: 17500,
    stock: 4,
    image:
      'https://images.unsplash.com/photo-1527443154391-507e9dc6c5cc?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_prodesk_mini',
    name: 'HP ProDesk Mini PC',
    sku: 'SKU-PC-PD400',
    barcode: '8901002004',
    category: 'Desktops',
    price: 6400,
    stock: 10,
    image:
      'https://images.unsplash.com/photo-1591799264318-7e6ef8ddb7ea?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_dell_27_4k',
    name: 'Dell 27" 4K Monitor',
    sku: 'SKU-MON-U2723',
    barcode: '8901003001',
    category: 'Monitors',
    price: 4600,
    stock: 7,
    image:
      'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_lg_34_uw',
    name: 'LG 34" UltraWide',
    sku: 'SKU-MON-LG34',
    barcode: '8901003002',
    category: 'Monitors',
    price: 5800,
    stock: 5,
    image:
      'https://images.unsplash.com/photo-1586210579191-33b45e38fa2c?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_ssd_990',
    name: 'Samsung 990 Pro 2TB SSD',
    sku: 'SKU-SSD-990P2T',
    barcode: '8901004001',
    category: 'Accessories',
    price: 1750,
    stock: 18,
    image:
      'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_keychron_k2',
    name: 'Keychron K2 Keyboard',
    sku: 'SKU-KBD-K2PRO',
    barcode: '8901004002',
    category: 'Accessories',
    price: 950,
    stock: 14,
    image:
      'https://images.unsplash.com/photo-1595225476474-87563907a212?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_mx_mouse',
    name: 'Logitech MX Master 3S',
    sku: 'SKU-ACC-MX3S',
    barcode: '8901004003',
    category: 'Accessories',
    price: 750,
    stock: 22,
    image:
      'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'prod_wifi_router',
    name: 'TP-Link Wi-Fi 6 Router',
    sku: 'SKU-NET-AX5400',
    barcode: '8901004004',
    category: 'Accessories',
    price: 1200,
    stock: 9,
    image:
      'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=240&auto=format&fit=crop&q=80',
  },
]
