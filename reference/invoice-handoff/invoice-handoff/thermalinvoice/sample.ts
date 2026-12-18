import { InvoiceData } from './types';
export const SAMPLE: InvoiceData = {
  invoiceNo: 'INV-20119-001031', dateTime: '28/10/2026 12:41', biller: 'Ravi Kumar',
  customer: { name: 'Sunitha', phone: '98480 12345' },
  seller: { legalName: 'Vedic Hivery Foods Pvt Ltd', branchName: 'Vedic Hivery - Kondapur', address: 'Plot 14, Botanical Garden Rd, Kondapur, Hyderabad, Telangana 500084', phone: '040 4012 3456', gstin: '36AABCV1234F1Z5', fssai: '13620011000123' },
  items: [
    { name: 'Litchi Honey', variation: '500 g', qty: 2, mrp: 450, discount: 50, gstRate: 5, hsn: '0409', batch: 'LH2609A', expiry: '09/28' },
    { name: 'Wild Forest Honey', variation: '1 kg', qty: 1, mrp: 820, gstRate: 5, hsn: '0409', batch: 'WF2608C', expiry: '08/28' },
    { name: 'Honey Dipper Wooden', qty: 1, mrp: 120, gstRate: 18, hsn: '4419', batch: 'HD2607', expiry: '-' },
    { name: 'Amla Honey Candy', variation: 'Pack of 10', qty: 3, mrp: 60, gstRate: 12, hsn: '1704', batch: 'AC2610B', expiry: '04/27' },
  ],
  payments: [{ mode: 'UPI', amount: 1000 }, { mode: 'Cash', amount: 970 }],
  qrValue: 'https://vedichivery.in/b/INV-20119-001031', returnPolicy: 'Goods once sold can be returned within 7 days with this bill.',
};
