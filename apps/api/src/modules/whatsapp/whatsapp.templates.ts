/**
 * Meta WhatsApp Cloud API — required Gumasta message templates.
 * Names must be lowercase + underscores. Created via WABA message_templates API.
 */
export type WhatsAppTemplateKey =
  | 'mobile_otp'
  | 'account_ready'
  | 'appointment_confirm'
  | 'appointment_status'
  | 'salon_invoice'
  | 'order_confirm'
  | 'order_shipped'
  | 'order_abandoned'
  | 'order_checkout_pending'
  | 'order_delivered'
  | 'order_cod_collected'
  | 'order_refund'
  | 'staff_new_order'
  | 'staff_pack_ready'
  | 'rent_invoice'
  | 'rent_due_reminder';

export type WhatsAppTemplateDef = {
  key: WhatsAppTemplateKey;
  /** Meta template name */
  name: string;
  language: string;
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  body: string;
  /** Example values for each {{n}} placeholder (Meta requires examples on create) */
  example: string[];
};

export const WHATSAPP_TEMPLATES: WhatsAppTemplateDef[] = [
  {
    key: 'mobile_otp',
    name: 'gumasta_app_otp',
    language: 'en_US',
    category: 'AUTHENTICATION',
    // Meta AUTHENTICATION templates have a fixed body (custom text is rejected). Shown here for reference;
    // the real components are built in WhatsAppClient.createTemplate (security note + expiry footer + Copy code).
    body: '{{1}} is your verification code. For your security, do not share this code.',
    example: ['4829'],
  },
  {
    key: 'account_ready',
    name: 'hello_test',
    language: 'en',
    category: 'UTILITY',
    body: 'Hello {{1}}, your Gumasta account is ready.',
    example: ['nani'],
  },
  {
    key: 'appointment_confirm',
    name: 'gumasta_appointment_confirm',
    language: 'en',
    category: 'UTILITY',
    body: 'Hi {{1}}, your appointment at {{2}} is confirmed for {{3}} ({{4}}). Service: {{5}}. See you soon!',
    example: ['Priya', 'GlowSpa', '21 Jul 2026', '11:00 AM', 'Haircut'],
  },
  {
    key: 'appointment_status',
    name: 'gumasta_appointment_status',
    language: 'en',
    category: 'UTILITY',
    body: 'Hi {{1}}, this is an update about your appointment at {{2}} scheduled on {{3}}. The current status of your booking is {{4}}. Please reply to this message if you have any questions or need to reschedule.',
    example: ['Priya', 'GlowSpa', '21 Jul 2026 11:00 AM', 'CONFIRMED'],
  },
  {
    key: 'salon_invoice',
    name: 'gumasta_salon_invoice',
    language: 'en',
    category: 'UTILITY',
    body: 'Hi {{1}}, thank you for visiting {{2}}. Invoice {{3}} dated {{4}}. Total: INR {{5}}. Payment: {{6}}. We appreciate your visit!',
    example: ['Priya', 'GlowSpa', 'INV-1001', '21 Jul 2026', '1499', 'UPI'],
  },
  {
    key: 'order_confirm',
    name: 'gumasta_order_confirm',
    language: 'en',
    category: 'UTILITY',
    body: 'Hi {{1}}, your order {{2}} at {{3}} is confirmed. Total: INR {{4}}. We will notify you when it ships.',
    example: ['Ravi', 'ORD-1001', 'DryTuch', '899'],
  },
  {
    key: 'order_shipped',
    name: 'gumasta_order_shipped',
    language: 'en',
    category: 'UTILITY',
    body: 'Hi {{1}}, good news! Your order {{2}} from {{3}} has been shipped and is on its way to you. You can use tracking number {{4}} to follow the delivery. Thank you for shopping with us.',
    example: ['Ravi', 'ORD-1001', 'DryTuch', 'DLV123456789'],
  },
  {
    key: 'order_abandoned',
    name: 'gumasta_order_abandoned',
    language: 'en',
    category: 'MARKETING',
    body:
      'Hi {{1}}, you recently visited {{2}} to order {{3}}, but your order was not completed. Special price: INR {{4}} (MRP {{5}}). Complete here: {{6}}. Reply HELP for assistance.',
    example: [
      'Sumit',
      'Nish Crafts',
      'Handmade Flower Bouquet',
      '999',
      '2999',
      'https://nishcrafts.in/products/bouquet',
    ],
  },
  {
    key: 'order_checkout_pending',
    name: 'gumasta_checkout_pending',
    language: 'en',
    category: 'UTILITY',
    body:
      'Hi {{1}}, your order {{2}} at {{3}} is awaiting payment. Items: {{4}}. Total: INR {{5}}. Complete payment: {{6}}. Reply HELP if you need assistance.',
    example: [
      'Ravi',
      'NC-1024',
      'Nish Crafts',
      'Rose bouquet ×1, Greeting card ×1',
      '1499',
      'https://nishcrafts.in/track?orderNumber=NC-1024',
    ],
  },
  {
    key: 'order_delivered',
    name: 'gumasta_order_delivered',
    language: 'en',
    category: 'UTILITY',
    body:
      'Hi {{1}}, your order {{2}} from {{3}} was delivered. Thank you for shopping with us!',
    example: ['Ravi', 'NC-1024', 'Nish Crafts'],
  },
  {
    key: 'order_cod_collected',
    name: 'gumasta_order_cod_collected',
    language: 'en',
    category: 'UTILITY',
    body:
      'Hi {{1}}, we received INR {{4}} for your COD order {{2}} at {{3}}. Your order is fully paid. Thank you!',
    example: ['Ravi', 'NC-1024', 'Nish Crafts', '899'],
  },
  {
    key: 'order_refund',
    name: 'gumasta_order_refund',
    language: 'en',
    category: 'UTILITY',
    body:
      'Hi {{1}}, refund for order {{2}} at {{3}} is processed. Amount: INR {{4}}. It may take 5-7 business days to reflect.',
    example: ['Ravi', 'NC-1024', 'Nish Crafts', '1499'],
  },
  {
    key: 'staff_new_order',
    name: 'gumasta_staff_new_order',
    language: 'en',
    category: 'UTILITY',
    body:
      'Hi {{1}}, new store order {{2}} at {{3}}. Customer {{4}}. Total INR {{5}}. Payment: {{6}}. Action: {{7}}. Reply DESK for your queue.',
    example: [
      'Sravani',
      'NC-1024',
      'Nish Crafts',
      'Ravi K',
      '1499',
      'PENDING',
      'Collect payment in admin',
    ],
  },
  {
    key: 'staff_pack_ready',
    name: 'gumasta_staff_pack_ready',
    language: 'en',
    category: 'UTILITY',
    body:
      'Hi {{1}}, order {{2}} at {{3}} is ready to pack. Items: {{4}}. Total INR {{5}}. Reply DESK for pack queue.',
    example: ['Raju', 'NC-1024', 'Nish Crafts', 'Bouquet x1, Card x1', '1499'],
  },
  {
    key: 'rent_invoice',
    name: 'gumasta_rent_invoice',
    language: 'en',
    category: 'UTILITY',
    body: 'Hi {{1}}, your rent invoice {{2}} from {{3}} for the period {{4}} has been generated and is ready for payment. Invoice amount: INR {{5}}. Payment due date: {{6}}. Unit or space: {{7}}. Please make the payment before the due date to avoid late charges. Thank you.',
    example: ['TechNova', 'WR-0001', 'Amoghnya Workspace', 'Aug 2026', '45000', '05 Sep 2026', 'A-101'],
  },
  {
    key: 'rent_due_reminder',
    name: 'gumasta_rent_due_reminder',
    language: 'en',
    category: 'UTILITY',
    body: 'Hi {{1}}, this is a friendly reminder that invoice {{2}} from {{3}} for INR {{4}} is due on {{5}}. Your current outstanding balance is INR {{6}} for unit {{7}}. Please complete the payment on time. If you have already paid, kindly ignore this message. Thank you.',
    example: ['TechNova', 'WR-0001', 'Amoghnya Workspace', '45000', '05 Sep 2026', '45000', 'A-101'],
  },
];

export function templateByKey(key: WhatsAppTemplateKey): WhatsAppTemplateDef {
  const t = WHATSAPP_TEMPLATES.find((x) => x.key === key);
  if (!t) throw new Error(`Unknown WhatsApp template key: ${key}`);
  return t;
}

export function salonTemplateKeys(): WhatsAppTemplateKey[] {
  return ['appointment_confirm', 'appointment_status', 'salon_invoice'];
}

export function storeTemplateKeys(): WhatsAppTemplateKey[] {
  return [
    'order_confirm',
    'order_shipped',
    'order_abandoned',
    'order_checkout_pending',
    'order_delivered',
    'order_cod_collected',
    'order_refund',
    'staff_new_order',
    'staff_pack_ready',
  ];
}

export function workspaceTemplateKeys(): WhatsAppTemplateKey[] {
  return ['rent_invoice', 'rent_due_reminder'];
}

/** Login OTP + welcome — every industry surface. */
export function platformTemplateKeys(): WhatsAppTemplateKey[] {
  return ['mobile_otp', 'account_ready'];
}
