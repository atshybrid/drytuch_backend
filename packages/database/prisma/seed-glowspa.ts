/**
 * Seed GlowSpa demo tenant (Spa & Salon industry).
 * Run: pnpm db:seed-glowspa
 * Requires: pnpm db:seed (industry SPA_SALON + SAC codes)
 */
import { PrismaClient, UserType, EntityStatus, SubscriptionStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const GLOW = {
  industryCode: 'SPA_SALON',
  businessName: 'GlowSpa',
  email: 'demo.glowspa@gumasta.demo',
  tenantMobile: '9100100009',
  mobile: '9000099999',
  mpin: '2468',
  firstName: 'Glow',
  lastName: 'Admin',
  slug: 'glowspa',
  /** Industry demo domain for client demos */
  customDomain: 'spa.amoghnya.in',
};

const PERMS = [
  'salon.read',
  'salon.manage',
  'salon.billing',
  'master.gst.read',
  'master.sac.read',
  'master.category.read',
  'partner.read',
  'partner.create',
  'partner.update',
  'tenant.read',
  'tenant.update',
];

async function main() {
  const industry = await prisma.industry.findFirst({
    where: { code: GLOW.industryCode, deletedAt: null },
  });
  if (!industry) {
    throw new Error(`Industry ${GLOW.industryCode} not found — run pnpm db:seed first`);
  }

  // Ensure industry modules
  for (const moduleCode of [
    'salon',
    'appointments',
    'memberships',
    'partner',
    'ai',
    'accounting',
  ]) {
    await prisma.industryModule.upsert({
      where: {
        industryId_moduleCode: { industryId: industry.id, moduleCode },
      },
      update: { isEnabled: true, deletedAt: null },
      create: { industryId: industry.id, moduleCode, isEnabled: true },
    });
  }

  const passwordHash = await bcrypt.hash('Demo@123', 12);
  const mpinHash = await bcrypt.hash(GLOW.mpin, 12);

  const existingTenant = await prisma.tenant.findFirst({
    where: { email: GLOW.email, deletedAt: null },
  });

  const tenant = existingTenant
    ? await prisma.tenant.update({
        where: { id: existingTenant.id },
        data: {
          businessName: GLOW.businessName,
          mobile: GLOW.tenantMobile,
          industryId: industry.id,
          status: EntityStatus.ACTIVE,
        },
      })
    : await prisma.tenant.create({
        data: {
          industryId: industry.id,
          businessName: GLOW.businessName,
          mobile: GLOW.tenantMobile,
          email: GLOW.email,
          status: EntityStatus.ACTIVE,
        },
      });

  const freePlan = await prisma.plan.findFirst({
    where: { code: 'FREE_TEST', deletedAt: null },
  });
  if (freePlan) {
    const endDate = new Date();
    endDate.setFullYear(endDate.getFullYear() + 1);
    let sub = await prisma.subscription.findFirst({
      where: { tenantId: tenant.id, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!sub) {
      sub = await prisma.subscription.create({
        data: {
          tenantId: tenant.id,
          planId: freePlan.id,
          status: SubscriptionStatus.ACTIVE,
          startDate: new Date(),
          endDate,
        },
      });
    } else {
      sub = await prisma.subscription.update({
        where: { id: sub.id },
        data: {
          planId: freePlan.id,
          status: SubscriptionStatus.ACTIVE,
          endDate,
        },
      });
    }
    await prisma.tenant.update({
      where: { id: tenant.id },
      data: { subscriptionId: sub.id, status: EntityStatus.ACTIVE },
    });
  }

  let role = await prisma.role.findFirst({
    where: { tenantId: tenant.id, code: 'TENANT_ADMIN', deletedAt: null },
  });
  if (!role) {
    role = await prisma.role.create({
      data: {
        tenantId: tenant.id,
        name: 'Salon Admin',
        code: 'TENANT_ADMIN',
        description: `Administrator for ${GLOW.businessName}`,
        isSystem: true,
        status: EntityStatus.ACTIVE,
      },
    });
  }

  const permissions = await prisma.permission.findMany({
    where: { code: { in: PERMS } },
  });
  for (const perm of permissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
      update: {},
      create: { roleId: role.id, permissionId: perm.id },
    });
  }

  await prisma.user.updateMany({
    where: { mobile: GLOW.mobile, email: { not: GLOW.email }, deletedAt: null },
    data: { mobile: null },
  });

  const user = await prisma.user.upsert({
    where: { email: GLOW.email },
    update: {
      mobile: GLOW.mobile,
      mpinHash,
      passwordHash,
      firstName: GLOW.firstName,
      lastName: GLOW.lastName,
      tenantId: tenant.id,
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
      deletedAt: null,
    },
    create: {
      email: GLOW.email,
      mobile: GLOW.mobile,
      mpinHash,
      passwordHash,
      firstName: GLOW.firstName,
      lastName: GLOW.lastName,
      tenantId: tenant.id,
      userType: UserType.TENANT,
      status: EntityStatus.ACTIVE,
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    update: {},
    create: { userId: user.id, roleId: role.id },
  });

  // Free custom domain if another salon row holds it
  await prisma.salonSettings.updateMany({
    where: {
      customDomain: GLOW.customDomain,
      tenantId: { not: tenant.id },
    },
    data: { customDomain: null },
  });

  const settings = await prisma.salonSettings.upsert({
    where: { tenantId: tenant.id },
    update: {
      salonName: 'GlowSpa',
      slug: GLOW.slug,
      customDomain: GLOW.customDomain,
      tagline: 'Calm beauty. Clear glow.',
      description:
        'Premium hair, skin, and spa studio — book online or walk in. GST-ready billing.',
      phone: GLOW.mobile,
      email: GLOW.email,
      city: 'Hyderabad',
      state: 'Telangana',
      openTime: '10:00',
      closeTime: '21:00',
      bookingEnabled: true,
      primaryColor: '#1F4D3A',
      accentColor: '#C4A484',
      whatsappNumber: GLOW.mobile,
    },
    create: {
      tenantId: tenant.id,
      salonName: 'GlowSpa',
      slug: GLOW.slug,
      customDomain: GLOW.customDomain,
      tagline: 'Calm beauty. Clear glow.',
      description:
        'Premium hair, skin, and spa studio — book online or walk in. GST-ready billing.',
      phone: GLOW.mobile,
      email: GLOW.email,
      city: 'Hyderabad',
      state: 'Telangana',
      openTime: '10:00',
      closeTime: '21:00',
      bookingEnabled: true,
      primaryColor: '#1F4D3A',
      accentColor: '#C4A484',
      whatsappNumber: GLOW.mobile,
    },
  });

  const gst18 = await prisma.gstRate.findFirst({ where: { code: 'GST18' } });
  const sac = await prisma.sacCode.findFirst({ where: { code: '999723' } });
  if (!gst18) throw new Error('GST18 missing — run pnpm db:seed');

  const cats = [
    { name: 'Hair', slug: 'hair', sortOrder: 1 },
    { name: 'Skin', slug: 'skin', sortOrder: 2 },
    { name: 'Nails', slug: 'nails', sortOrder: 3 },
    { name: 'Spa', slug: 'spa', sortOrder: 4 },
  ];
  const catIds: Record<string, string> = {};
  for (const c of cats) {
    const row = await prisma.salonServiceCategory.upsert({
      where: { tenantId_slug: { tenantId: tenant.id, slug: c.slug } },
      update: { name: c.name, sortOrder: c.sortOrder, isActive: true, deletedAt: null },
      create: {
        tenantId: tenant.id,
        name: c.name,
        slug: c.slug,
        sortOrder: c.sortOrder,
        isActive: true,
      },
    });
    catIds[c.slug] = row.id;
  }

  const services = [
    {
      name: 'Signature Haircut',
      slug: 'signature-haircut',
      category: 'hair',
      durationMins: 45,
      price: 699,
      featured: true,
    },
    {
      name: 'Global Color',
      slug: 'global-color',
      category: 'hair',
      durationMins: 120,
      price: 2499,
      featured: true,
    },
    {
      name: 'Keratin Smooth',
      slug: 'keratin-smooth',
      category: 'hair',
      durationMins: 150,
      price: 4499,
    },
    {
      name: 'Glow Facial',
      slug: 'glow-facial',
      category: 'skin',
      durationMins: 60,
      price: 1299,
      featured: true,
    },
    {
      name: 'Cleanup',
      slug: 'cleanup',
      category: 'skin',
      durationMins: 40,
      price: 599,
    },
    {
      name: 'Classic Manicure',
      slug: 'classic-manicure',
      category: 'nails',
      durationMins: 40,
      price: 499,
    },
    {
      name: 'Spa Pedicure',
      slug: 'spa-pedicure',
      category: 'nails',
      durationMins: 55,
      price: 799,
    },
    {
      name: 'Aroma Massage 60',
      slug: 'aroma-massage-60',
      category: 'spa',
      durationMins: 60,
      price: 1899,
      featured: true,
    },
  ];

  const serviceIds: Record<string, string> = {};
  for (const s of services) {
    const row = await prisma.salonService.upsert({
      where: { tenantId_slug: { tenantId: tenant.id, slug: s.slug } },
      update: {
        name: s.name,
        categoryId: catIds[s.category],
        durationMins: s.durationMins,
        price: s.price,
        gstRateId: gst18.id,
        sacId: sac?.id,
        isFeatured: !!s.featured,
        isActive: true,
        deletedAt: null,
      },
      create: {
        tenantId: tenant.id,
        categoryId: catIds[s.category],
        name: s.name,
        slug: s.slug,
        durationMins: s.durationMins,
        bufferMins: 10,
        price: s.price,
        gstRateId: gst18.id,
        sacId: sac?.id,
        isFeatured: !!s.featured,
        isActive: true,
      },
    });
    serviceIds[s.slug] = row.id;
  }

  const staffDefs = [
    {
      name: 'Ananya Reddy',
      role: 'STYLIST' as const,
      color: '#1F4D3A',
      commissionPct: 15,
      baseSalary: 18000,
      services: ['signature-haircut', 'global-color', 'keratin-smooth'],
    },
    {
      name: 'Meera Shah',
      role: 'THERAPIST' as const,
      color: '#5B7C6A',
      commissionPct: 20,
      baseSalary: 16000,
      services: ['glow-facial', 'cleanup', 'aroma-massage-60'],
    },
    {
      name: 'Priya Nair',
      role: 'NAIL_TECH' as const,
      color: '#C4A484',
      commissionPct: 18,
      baseSalary: 14000,
      services: ['classic-manicure', 'spa-pedicure'],
    },
  ];

  for (const st of staffDefs) {
    let staff = await prisma.salonStaff.findFirst({
      where: { tenantId: tenant.id, name: st.name, deletedAt: null },
    });
    if (!staff) {
      staff = await prisma.salonStaff.create({
        data: {
          tenantId: tenant.id,
          name: st.name,
          role: st.role,
          color: st.color,
          commissionPct: st.commissionPct,
          baseSalary: st.baseSalary,
          isActive: true,
          specialties: st.services,
        },
      });
    } else {
      await prisma.salonStaff.update({
        where: { id: staff.id },
        data: {
          commissionPct: st.commissionPct,
          baseSalary: st.baseSalary,
          color: st.color,
        },
      });
    }
    await prisma.salonStaffService.deleteMany({ where: { staffId: staff.id } });
    await prisma.salonStaffService.createMany({
      data: st.services
        .map((slug) => serviceIds[slug])
        .filter(Boolean)
        .map((serviceId) => ({ staffId: staff!.id, serviceId })),
    });
  }

  const client = await prisma.salonClient.upsert({
    where: {
      tenantId_mobile: { tenantId: tenant.id, mobile: '9876501234' },
    },
    update: { name: 'Sneha Kapoor', tags: ['VIP', 'Bridal'] },
    create: {
      tenantId: tenant.id,
      name: 'Sneha Kapoor',
      mobile: '9876501234',
      email: 'sneha@example.com',
      gender: 'Female',
      tags: ['VIP', 'Bridal'],
      notes: 'Prefers Ananya for hair. Sensitive to fragrance.',
    },
  });

  const existingPkg = await prisma.salonPackage.findFirst({
    where: { tenantId: tenant.id, name: 'Glow Membership 4', deletedAt: null },
  });
  if (existingPkg) {
    await prisma.salonPackage.update({
      where: { id: existingPkg.id },
      data: {
        price: 3999,
        items: [
          { serviceId: serviceIds['glow-facial'], qty: 2 },
          { serviceId: serviceIds['signature-haircut'], qty: 2 },
        ],
        gstRateId: gst18.id,
        sacId: sac?.id,
        isActive: true,
      },
    });
  } else {
    await prisma.salonPackage.create({
      data: {
        tenantId: tenant.id,
        name: 'Glow Membership 4',
        description: '2 facials + 2 signature cuts, valid 90 days',
        price: 3999,
        validityDays: 90,
        items: [
          { serviceId: serviceIds['glow-facial'], qty: 2 },
          { serviceId: serviceIds['signature-haircut'], qty: 2 },
        ],
        gstRateId: gst18.id,
        sacId: sac?.id,
        isActive: true,
      },
    });
  }

  // Treatment rooms
  for (const [i, room] of [
    { name: 'Spa Suite 1', code: 'S1' },
    { name: 'Spa Suite 2', code: 'S2' },
    { name: 'Facial Room', code: 'F1' },
    { name: 'Hair Studio', code: 'H1' },
  ].entries()) {
    await prisma.salonRoom.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: room.code } },
      update: { name: room.name, sortOrder: i + 1, isActive: true },
      create: {
        tenantId: tenant.id,
        name: room.name,
        code: room.code,
        sortOrder: i + 1,
      },
    });
  }

  // Demo coupon — 10% off, min ₹500
  await prisma.salonCoupon.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'GLOW10' } },
    update: {
      name: '10% off services',
      type: 'PERCENT',
      value: 10,
      minBill: 500,
      maxDiscount: 800,
      isActive: true,
    },
    create: {
      tenantId: tenant.id,
      code: 'GLOW10',
      name: '10% off services',
      type: 'PERCENT',
      value: 10,
      minBill: 500,
      maxDiscount: 800,
      usageLimit: 1000,
    },
  });

  // Active membership wallet for demo client
  const pkg = await prisma.salonPackage.findFirst({
    where: { tenantId: tenant.id, name: 'Glow Membership 4', deletedAt: null },
  });
  const existingMem = await prisma.salonMembership.findFirst({
    where: { tenantId: tenant.id, clientId: client.id, name: 'Glow Wallet' },
  });
  if (existingMem) {
    await prisma.salonMembership.update({
      where: { id: existingMem.id },
      data: {
        prepaidBalance: 5000,
        balanceSessions: 4,
        status: 'ACTIVE',
        packageId: pkg?.id,
      },
    });
  } else {
    await prisma.salonMembership.create({
      data: {
        tenantId: tenant.id,
        clientId: client.id,
        packageId: pkg?.id,
        name: 'Glow Wallet',
        startDate: new Date(),
        endDate: new Date(Date.now() + 90 * 86400000),
        prepaidBalance: 5000,
        balanceSessions: 4,
        status: 'ACTIVE',
      },
    });
  }

  console.log('✅ GlowSpa salon seeded');
  console.log(`   Tenant: ${tenant.businessName} (${tenant.id})`);
  console.log(`   Admin login: ${GLOW.mobile} / MPIN ${GLOW.mpin} · password Demo@123`);
  console.log(`   Public slug: ${settings.slug}`);
  console.log(`   Demo domain: https://${GLOW.customDomain}`);
  console.log(`   Desk: https://${GLOW.customDomain}/salon/login`);
  console.log(`   Booking: https://${GLOW.customDomain}/book/${settings.slug}`);
  console.log(`   Sample client: ${client.name} (${client.mobile}) — coupon GLOW10, wallet ₹5000`);
  if (freePlan) {
    console.log(`   Subscription: FREE_TEST (₹0) · ACTIVE until +1 year`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
